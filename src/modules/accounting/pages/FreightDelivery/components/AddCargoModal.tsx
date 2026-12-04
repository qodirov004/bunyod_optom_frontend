import React, { useEffect, useState } from 'react';
import {
  Modal,
  Form,
  Select,
  Input,
  InputNumber,
  Button,
  Row,
  Col,
  Space,
  Tag,
  Segmented,
  Spin,
  Card,
  Typography,
  message,
} from 'antd';
import { PlusOutlined, DeleteOutlined, EnvironmentOutlined } from '@ant-design/icons';
import axiosInstance from '@/api/axiosInstance';
import {
  freightApi,
  fetchFromLocations,
  fetchToLocations,
} from '@/modules/accounting/api/freight/freightapi';
import {
  FromLocation,
  ToLocation,
  ProductCreate,
  RaysCreate,
} from '@/modules/accounting/types/freight.types';

const { Option } = Select;
const { TextArea } = Input;
const { Text } = Typography;

type TripDirection = 'outbound' | 'return';

interface ClientItem {
  id: number;
  first_name?: string;
  last_name?: string;
  number?: string;
  company?: string;
}

interface TripClientRef {
  id?: number;
}

export interface AddCargoTripInfo {
  id: number;
  from1?: string;
  to_go?: string;
  is_empty_outbound?: boolean;
  is_empty_return?: boolean;
  client?: Array<TripClientRef | number>;
}

interface ProductRowValue {
  name: string;
  price: number;
  count: number;
  from_location: number;
  to_location: number;
  description?: string;
}

interface AddCargoFormValues {
  client: number;
  products: ProductRowValue[];
}

interface AddCargoModalProps {
  trip: AddCargoTripInfo | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const formatNumberInput = (value: string | number | undefined): string =>
  value !== undefined && value !== null && value !== ''
    ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : '';

const parseNumberInput = (value: string | undefined): string =>
  value ? value.replace(/\$\s?|(,*)/g, '') : '';

const formatClientName = (client: ClientItem): string => {
  const company = client.company?.trim();
  const fullName = `${client.first_name || ''} ${client.last_name || ''}`.trim();
  return company || fullName || `Mijoz #${client.id}`;
};

const extractClientIds = (rawClients: unknown): number[] => {
  if (!Array.isArray(rawClients)) return [];
  return rawClients
    .map((entry) => {
      if (typeof entry === 'number') return entry;
      if (entry && typeof entry === 'object' && 'id' in entry) {
        const idVal = Number((entry as TripClientRef).id);
        return Number.isNaN(idVal) ? null : idVal;
      }
      return null;
    })
    .filter((id): id is number => id !== null);
};

const AddCargoModal: React.FC<AddCargoModalProps> = ({
  trip,
  open,
  onClose,
  onSuccess,
}) => {
  const [form] = Form.useForm<AddCargoFormValues>();
  const [messageApi, contextHolder] = message.useMessage();
  const [direction, setDirection] = useState<TripDirection>('return');
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [fromLocations, setFromLocations] = useState<FromLocation[]>([]);
  const [toLocations, setToLocations] = useState<ToLocation[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !trip) return;

    const defaultDirection: TripDirection = trip.is_empty_return
      ? 'return'
      : trip.is_empty_outbound
        ? 'outbound'
        : 'return';
    setDirection(defaultDirection);
    form.setFieldsValue({
      client: undefined,
      products: [{} as ProductRowValue],
    });
  }, [open, trip, form]);

  useEffect(() => {
    if (!open) return;
    if (clients.length > 0 && fromLocations.length > 0 && toLocations.length > 0) return;

    let cancelled = false;
    const loadOptions = async () => {
      setLoadingOptions(true);
      try {
        const [clientsRes, fromRes, toRes] = await Promise.all([
          axiosInstance.get('/clients/'),
          fetchFromLocations(),
          fetchToLocations(),
        ]);
        if (cancelled) return;
        setClients(Array.isArray(clientsRes.data) ? clientsRes.data : []);
        setFromLocations(Array.isArray(fromRes) ? fromRes : []);
        setToLocations(Array.isArray(toRes) ? toRes : []);
      } catch (err) {
        console.error('Error loading cargo form options:', err);
        if (!cancelled) {
          messageApi.error("Ma'lumotlarni yuklashda xatolik yuz berdi");
        }
      } finally {
        if (!cancelled) {
          setLoadingOptions(false);
        }
      }
    };

    loadOptions();
    return () => {
      cancelled = true;
    };
  }, [open, clients.length, fromLocations.length, toLocations.length, messageApi]);

  const existingTripClientIds = extractClientIds(trip?.client);

  const handleFinish = async (values: AddCargoFormValues) => {
    if (!trip) return;
    if (!values.products || values.products.length === 0) {
      messageApi.error("Kamida bitta mahsulot kiriting");
      return;
    }

    setSubmitting(true);
    try {
      const freshTrip = await freightApi.getRaysById(trip.id);
      const freshClientIds = extractClientIds(freshTrip?.client);
      const directionPrefix = direction === 'outbound' ? '[Borish]' : '[Qaytish]';

      let createdCount = 0;
      for (const product of values.products) {
        const trimmedDesc = (product.description || '').trim();
        const formattedDescription = trimmedDesc
          ? `${directionPrefix} ${trimmedDesc}`
          : directionPrefix;

        const productPayload: ProductCreate = {
          name: product.name,
          price: Number(product.price),
          count: Number(product.count),
          description: formattedDescription,
          from_location: Number(product.from_location),
          to_location: Number(product.to_location),
          client: Number(values.client),
          rays: trip.id,
          is_total_price: true,
        };

        await freightApi.createProduct(productPayload);
        createdCount += 1;
      }

      if (createdCount > 0) {
        const mergedClients = Array.from(new Set([...freshClientIds, Number(values.client)]));
        const updatePayload: Partial<RaysCreate> = {
          client: mergedClients,
        };

        if (direction === 'outbound' && freshTrip?.is_empty_outbound) {
          updatePayload.is_empty_outbound = false;
        }
        if (direction === 'return' && freshTrip?.is_empty_return) {
          updatePayload.is_empty_return = false;
        }

        const firstProduct = values.products[0];
        if (!freshTrip?.from1 && firstProduct?.from_location) {
          const fromName = fromLocations.find((l) => l.id === Number(firstProduct.from_location))?.name;
          if (fromName) {
            updatePayload.from1 = fromName;
          }
        }
        if (!freshTrip?.to_go && firstProduct?.to_location) {
          const toName = toLocations.find((l) => l.id === Number(firstProduct.to_location))?.name;
          if (toName) {
            updatePayload.to_go = toName;
          }
        }

        await freightApi.updateRays(trip.id, updatePayload);
      }

      messageApi.success("Yuk va mijoz reysga muvaffaqiyatli qo'shildi");
      form.resetFields();
      onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error('Error adding cargo to trip:', error);
      const errMsg = error instanceof Error ? error.message : "Yuk qo'shishda xatolik yuz berdi";
      messageApi.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <Space wrap>
          <span>Faol reysga yuk qo&apos;shish</span>
          {trip && <Tag color="blue">Reys #{trip.id}</Tag>}
          {trip?.from1 && trip?.to_go && (
            <Tag icon={<EnvironmentOutlined />} color="default">
              {trip.from1} → {trip.to_go}
            </Tag>
          )}
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width={760}
      destroyOnClose
    >
      {contextHolder}
      {loadingOptions ? (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>Ma&apos;lumotlar yuklanmoqda...</div>
        </div>
      ) : (
        <Form form={form} layout="vertical" onFinish={handleFinish}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              padding: '10px 12px',
              background: '#fafafa',
              border: '1px solid #f0f0f0',
              borderRadius: 8,
              marginBottom: 16,
            }}
          >
            <div>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                Qaysi yo&apos;nalishga yuk qo&apos;shilyapti?
              </Text>
              <Space size={6} wrap>
                {trip?.is_empty_outbound && <Tag color="orange">Borishda pustoy</Tag>}
                {trip?.is_empty_return && <Tag color="purple">Qaytishda pustoy</Tag>}
                {!trip?.is_empty_outbound && !trip?.is_empty_return && (
                  <Tag color="green">Qo&apos;shimcha yuk</Tag>
                )}
              </Space>
            </div>
            <Segmented
              value={direction}
              options={[
                { label: 'Borish [Borish]', value: 'outbound' },
                { label: 'Qaytish [Qaytish]', value: 'return' },
              ]}
              onChange={(val) => setDirection(val as TripDirection)}
            />
          </div>

          <Form.Item
            name="client"
            label="Mijoz"
            rules={[{ required: true, message: 'Iltimos, mijozni tanlang!' }]}
          >
            <Select
              placeholder="Mijozni tanlang"
              showSearch
              optionFilterProp="children"
            >
              {clients.map((c) => {
                const alreadyAttached = existingTripClientIds.includes(c.id);
                return (
                  <Option key={c.id} value={c.id}>
                    {formatClientName(c)} {c.number ? `(${c.number})` : ''}
                    {alreadyAttached ? ' — (Reysda mavjud)' : ''}
                  </Option>
                );
              })}
            </Select>
          </Form.Item>

          <Form.List name="products">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }, index) => (
                  <Card
                    key={key}
                    size="small"
                    title={`Mahsulot #${index + 1}`}
                    extra={
                      fields.length > 1 ? (
                        <Button
                          type="text"
                          danger
                          size="small"
                          icon={<DeleteOutlined />}
                          onClick={() => remove(name)}
                        >
                          O&apos;chirish
                        </Button>
                      ) : null
                    }
                    style={{
                      marginBottom: 12,
                      background: '#fcfcfc',
                      border: '1px solid #f0f0f0',
                      borderRadius: 8,
                    }}
                  >
                    <Row gutter={[12, 12]}>
                      <Col span={24} sm={12}>
                        <Form.Item
                          {...restField}
                          name={[name, 'name']}
                          label="Mahsulot nomi"
                          rules={[{ required: true, message: 'Mahsulot nomini kiriting!' }]}
                        >
                          <Input placeholder="Mahsulot nomi" />
                        </Form.Item>
                      </Col>

                      <Col span={12} sm={6}>
                        <Form.Item
                          {...restField}
                          name={[name, 'price']}
                          label="Narxi (so'mda)"
                          rules={[{ required: true, message: 'Narxni kiriting!' }]}
                        >
                          <InputNumber
                            placeholder="Narx"
                            min={0}
                            style={{ width: '100%' }}
                            formatter={formatNumberInput}
                            parser={parseNumberInput}
                          />
                        </Form.Item>
                      </Col>

                      <Col span={12} sm={6}>
                        <Form.Item
                          {...restField}
                          name={[name, 'count']}
                          label="Kubi"
                          rules={[{ required: true, message: 'Kubini kiriting!' }]}
                        >
                          <InputNumber
                            placeholder="Kubi"
                            min={1}
                            style={{ width: '100%' }}
                          />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={[12, 12]}>
                      <Col span={24} sm={12}>
                        <Form.Item
                          {...restField}
                          name={[name, 'from_location']}
                          label="Qayerdan"
                          rules={[{ required: true, message: 'Qayerdan manzilini tanlang!' }]}
                        >
                          <Select
                            placeholder="Qayerdan"
                            showSearch
                            optionFilterProp="children"
                          >
                            {fromLocations.map((loc) => (
                              <Option key={loc.id} value={loc.id}>
                                {loc.name}
                              </Option>
                            ))}
                          </Select>
                        </Form.Item>
                      </Col>

                      <Col span={24} sm={12}>
                        <Form.Item
                          {...restField}
                          name={[name, 'to_location']}
                          label="Qayerga"
                          rules={[{ required: true, message: 'Qayerga manzilini tanlang!' }]}
                        >
                          <Select
                            placeholder="Qayerga"
                            showSearch
                            optionFilterProp="children"
                          >
                            {toLocations.map((loc) => (
                              <Option key={loc.id} value={loc.id}>
                                {loc.name}
                              </Option>
                            ))}
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>

                    <Form.Item
                      {...restField}
                      name={[name, 'description']}
                      label="Izoh"
                      style={{ marginBottom: 0 }}
                    >
                      <TextArea placeholder="Izoh (ixtiyoriy)" rows={2} />
                    </Form.Item>
                  </Card>
                ))}

                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  onClick={() => add()}
                  style={{ marginBottom: 16 }}
                >
                  Yana mahsulot qo&apos;shish
                </Button>
              </>
            )}
          </Form.List>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={onClose} disabled={submitting}>
              Bekor qilish
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<PlusOutlined />}
              loading={submitting}
            >
              Reysga saqlash
            </Button>
          </div>
        </Form>
      )}
    </Modal>
  );
};

export default AddCargoModal;
