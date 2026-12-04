import React, { useState, useEffect } from 'react'
import {
  Form,
  Select,
  Input,
  InputNumber,
  Button,
  message,
  Card,
  Row,
  Col,
  Table,
  Divider,
  Typography,
  Space,
  Tag,
  Spin,
  Empty,
  Tabs,
  DatePicker,
  Alert,
  Segmented,
} from 'antd'
import type { FormInstance } from 'antd'
import dayjs from 'dayjs'
import {
  PlusOutlined,
  UserOutlined,
  ShoppingCartOutlined,
  DeleteOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons'
import axiosInstance from '@/api/axiosInstance'
import { API_URLS } from '@/api/apiConfig'
import { fetchFromLocations, fetchToLocations } from '@/modules/accounting/api/freight/freightapi'
import '../style/TripAdd.module.css'
import { FromLocation, ToLocation, ProductCreate } from '../../../types/freight.types'
import { freightApi } from '../../../api/freight/freightapi'
import ClientPayment from '../../../pages/Kassa/components/ClientPayment'
import { useCountries } from '../../../hooks/useCountries'

const { Option } = Select
const { TextArea } = Input
const { Text } = Typography

// Define local storage key
const DRAFT_TRIP_DATA_KEY = 'draft_trip_data';

type TripDirection = 'outbound' | 'return';

interface Client {
  id: number;
  first_name: string;
  last_name: string;
  number: string;
  company?: string;
}

// API-dan olingan haydovchi ma'lumotlari interfeysi
interface Driver {
  id: number;
  fullname: string;
  phone_number: string;
  is_busy?: boolean;
  driver_id?: number;
  driver?: { id?: number };
}

interface Car {
  id: number;
  car_number: string;
  name: string;
  number: string;
  is_busy?: boolean;
}

interface Fourgon {
  id: number;
  name: string;
  number: string;
  is_busy?: boolean;
}

interface ClientProduct {
  id?: number;
  tempId: string;
  name: string;
  price: number;
  count: number;
  description: string;
  from_location: string;
  to_location: string;
  clientId: number;
}

// Tanlangan mijoz va mahsulotlari
interface SelectedClientData {
  client: Client;
  products: ClientProduct[];
}

interface DirectionState {
  isEmpty: boolean;
  selectedClients: SelectedClientData[];
  currentClientId: number | null;
  activeTabKey: string;
  emptyFromLocation?: number;
  emptyToLocation?: number;
}

const createInitialDirectionState = (): DirectionState => ({
  isEmpty: false,
  selectedClients: [],
  currentClientId: null,
  activeTabKey: '0',
  emptyFromLocation: undefined,
  emptyToLocation: undefined,
});

// Product form values type
interface ProductFormValues {
  name: string;
  price: number;
  count: number;
  description?: string;
  from_location?: string;
  to_location?: string;
}

interface PaymentClientItem extends Client {
  director_name: string;
  total_expected_amount_uzs: number;
  total_expected_amount_usd: number;
  products: ClientProduct[];
}

// Trip form values type
interface TripFormValues {
  driver: number;
  car: number;
  fourgon: number;
  price?: number;
  dr_price?: number;
  dp_price: number;
  driver_expense?: number;
  from1?: string;
  to_go?: string;
  kilometer: number;
  dp_information?: string;
  count?: number;
  country?: number;
  created_at?: dayjs.Dayjs | string | null;
}

interface TripAddProps {
  onSuccess?: () => void;
  title?: string;
  autoCompleteToHistory?: boolean;
}

// Helper function to generate a unique temporary ID
const generateTempId = () => {
  return Math.random().toString(36).substring(2, 15);
};

// Helper functions for local storage
const saveDraftToStorage = (draft: { outbound: DirectionState; return: DirectionState }) => {
  try {
    const hasProducts =
      draft.outbound.selectedClients.some(client => client.products?.length > 0) ||
      draft.return.selectedClients.some(client => client.products?.length > 0);
    if (!hasProducts && !draft.outbound.isEmpty && !draft.return.isEmpty) {
      return;
    }

    localStorage.setItem(DRAFT_TRIP_DATA_KEY, JSON.stringify(draft));
  } catch (error) {
    console.error('Error saving draft to localStorage:', error);
  }
};

const clearDraftFromStorage = () => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(DRAFT_TRIP_DATA_KEY);
      console.log('Draft data cleared from localStorage');
    }
  } catch (error) {
    console.error('Error clearing draft from localStorage:', error);
  }
};

const isProductDuplicate = (product1: ClientProduct, product2: ClientProduct): boolean => {
  return (
    product1.name === product2.name &&
    product1.price === product2.price &&
    product1.count === product2.count &&
    product1.from_location === product2.from_location &&
    product1.to_location === product2.to_location
  );
};

const formatClientLabel = (client: Client) =>
  client.company || `${client.first_name} ${client.last_name}`.trim();

const formatNumberInput = (value: string | number | undefined) =>
  value !== undefined && value !== null && value !== ''
    ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : '';

const parseNumberInput = (value: string | undefined): string =>
  value ? value.replace(/\$\s?|(,*)/g, '') : '';

interface TripDirectionCardProps {
  direction: TripDirection;
  title: string;
  emptyTagColor: string;
  emptyBadgeText: string;
  requireEmptyRoute: boolean;
  state: DirectionState;
  productForm: FormInstance<ProductFormValues>;
  clients: Client[];
  fromLocations: FromLocation[];
  toLocations: ToLocation[];
  onToggleMode: (isEmpty: boolean) => void;
  onEmptyRouteChange: (field: 'emptyFromLocation' | 'emptyToLocation', value?: number) => void;
  onAddClient: (clientId: number) => void;
  onRemoveClient: (clientIndex: number) => void;
  onTabChange: (activeKey: string) => void;
  onTabClick: (clientId: number) => void;
  onAddProduct: (values: ProductFormValues) => void;
  onRemoveProduct: (clientIndex: number, productIndex: number) => void;
}

const TripDirectionCard: React.FC<TripDirectionCardProps> = ({
  direction,
  title,
  emptyTagColor,
  emptyBadgeText,
  requireEmptyRoute,
  state,
  productForm,
  clients,
  fromLocations,
  toLocations,
  onToggleMode,
  onEmptyRouteChange,
  onAddClient,
  onRemoveClient,
  onTabChange,
  onTabClick,
  onAddProduct,
  onRemoveProduct,
}) => {
  const clientTabs = state.selectedClients.map((clientData, index) => ({
    key: index.toString(),
    label: (
      <span>
        {formatClientLabel(clientData.client)}
        <Tag color="blue" style={{ marginLeft: 8 }}>
          {clientData.products.length}
        </Tag>
      </span>
    ),
    children: (
      <div key={`${direction}-client-tab-${index}`}>
        <div className="client-info" style={{ marginBottom: 16 }}>
          <Space>
            <UserOutlined />
            <Text strong>{formatClientLabel(clientData.client)}</Text>
            <Text>({clientData.client.number})</Text>
            <Button
              type="text"
              danger
              onClick={() => onRemoveClient(index)}
            >
              O`chirish
            </Button>
          </Space>
        </div>

        <Card
          title="Mahsulot qo'shish"
          size="small"
          variant="borderless"
          style={{ marginBottom: 16, background: '#fcfcfc', border: '1px solid #f0f0f0', borderRadius: 8 }}
        >
          <Form
            form={productForm}
            name={`product-form-${direction}`}
            layout="vertical"
            onFinish={onAddProduct}
          >
            <Row gutter={[12, 12]}>
              <Col span={24} sm={12}>
                <Form.Item
                  name="name"
                  label="Mahsulot nomi"
                  rules={[{ required: true, message: 'Mahsulot nomini kiriting!' }]}
                >
                  <Input placeholder="Mahsulot nomi" />
                </Form.Item>
              </Col>

              <Col span={12} sm={6}>
                <Form.Item
                  name="price"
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
                  name="count"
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
                  name="from_location"
                  label="Qayerdan"
                  rules={[{ required: true, message: 'Please select origin location' }]}
                >
                  <Select placeholder="Select origin location" showSearch optionFilterProp="children">
                    {fromLocations.map(location => (
                      <Option key={location.id} value={location.id}>
                        {location.name}
                      </Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>

              <Col span={24} sm={12}>
                <Form.Item
                  name="to_location"
                  label="Qayerga"
                  rules={[{ required: true, message: 'Please select destination location' }]}
                >
                  <Select placeholder="Select destination location" showSearch optionFilterProp="children">
                    {toLocations.map(location => (
                      <Option key={location.id} value={location.id}>
                        {location.name}
                      </Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={[12, 12]}>
              <Col span={24}>
                <Form.Item
                  name="description"
                  label="Izoh"
                >
                  <TextArea placeholder="Izoh" rows={2} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item style={{ marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                icon={<PlusOutlined />}
              >
                Mahsulot qo`shish
              </Button>
            </Form.Item>
          </Form>
        </Card>

        {clientData.products.length > 0 ? (
          <Card title="Qo'shilgan mahsulotlar" size="small" style={{ marginTop: 12 }}>
            <Table
              size="small"
              scroll={{ x: 500 }}
              dataSource={clientData.products}
              rowKey={(record) => record.tempId}
              columns={[
                {
                  title: 'Mahsulot nomi',
                  dataIndex: 'name',
                  key: 'name',
                  ellipsis: true,
                  render: (name) => <span style={{ fontWeight: 500 }}>{name}</span>,
                },
                {
                  title: 'Narxi',
                  dataIndex: 'price',
                  key: 'price',
                  align: 'right',
                  width: 120,
                  render: (price) => <span style={{ whiteSpace: 'nowrap' }}>{Number(price).toLocaleString()} so&apos;m</span>,
                },
                {
                  title: 'Kubi',
                  dataIndex: 'count',
                  key: 'count',
                  align: 'center',
                  width: 80,
                  render: (count) => <span style={{ whiteSpace: 'nowrap' }}>{count}</span>,
                },
                {
                  title: 'Umumiy',
                  key: 'total',
                  align: 'right',
                  width: 130,
                  render: (_, record) => <span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{Number(record.price).toLocaleString()} so&apos;m</span>,
                },
                {
                  title: 'Amallar',
                  key: 'action',
                  align: 'center',
                  width: 75,
                  render: (_, _record, productIndex) => (
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => onRemoveProduct(index, productIndex)}
                    >
                      O`chirish
                    </Button>
                  ),
                },
              ]}
              pagination={false}
              summary={(pageData) => {
                const totalPrice = pageData.reduce((sum, current) => sum + (Number(current.price) || 0), 0);
                const totalCount = pageData.reduce((sum, current) => sum + (Number(current.count) || 0), 0);
                return (
                  <Table.Summary.Row style={{ background: '#fafafa', fontWeight: 600 }}>
                    <Table.Summary.Cell index={0} colSpan={2}>
                      <Text strong style={{ whiteSpace: 'nowrap' }}>Jami:</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="center">
                      <Text strong style={{ whiteSpace: 'nowrap' }}>{totalCount}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong style={{ whiteSpace: 'nowrap', color: '#1677ff' }}>
                        {totalPrice.toLocaleString()} so&apos;m
                      </Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} />
                  </Table.Summary.Row>
                );
              }}
            />
          </Card>
        ) : (
          <Empty description="Hali mahsulot qo'shilmagan" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </div>
    ),
  }));

  return (
    <Card
      title={
        <Space>
          <span>{title}</span>
          <Tag color={state.isEmpty ? emptyTagColor : 'green'}>
            {state.isEmpty ? emptyBadgeText : 'Yuk bilan'}
          </Tag>
        </Space>
      }
      extra={
        <Segmented
          size="small"
          value={state.isEmpty ? 'empty' : 'loaded'}
          options={[
            { label: 'Yuk bilan', value: 'loaded' },
            { label: "Bo'sh (pustoy)", value: 'empty' },
          ]}
          onChange={(val) => onToggleMode(val === 'empty')}
        />
      }
      variant="borderless"
      style={{
        marginBottom: 16,
        border: state.isEmpty ? '1px solid #ffd591' : '1px solid #f0f0f0',
        borderRadius: 8,
      }}
    >
      {state.isEmpty ? (
        <div>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            message={`${title} yo'nalishi bo'sh (pustoy) sifatida belgilanadi`}
            description="Bu yo'nalish uchun mijoz va mahsulot qo'shish shart emas."
          />
          <Row gutter={[12, 12]}>
            <Col span={24} sm={12}>
              <div style={{ marginBottom: 6, fontWeight: 500 }}>
                Qayerdan {requireEmptyRoute && <span style={{ color: '#ff4d4f' }}>*</span>}
              </div>
              <Select
                placeholder="Qayerdan (ixtiyoriy, to'liq bo'sh reysda shart)"
                allowClear
                showSearch
                optionFilterProp="children"
                style={{ width: '100%' }}
                value={state.emptyFromLocation}
                onChange={(val) => onEmptyRouteChange('emptyFromLocation', val)}
              >
                {fromLocations.map(location => (
                  <Option key={location.id} value={location.id}>
                    {location.name}
                  </Option>
                ))}
              </Select>
            </Col>
            <Col span={24} sm={12}>
              <div style={{ marginBottom: 6, fontWeight: 500 }}>
                Qayerga {requireEmptyRoute && <span style={{ color: '#ff4d4f' }}>*</span>}
              </div>
              <Select
                placeholder="Qayerga (ixtiyoriy, to'liq bo'sh reysda shart)"
                allowClear
                showSearch
                optionFilterProp="children"
                style={{ width: '100%' }}
                value={state.emptyToLocation}
                onChange={(val) => onEmptyRouteChange('emptyToLocation', val)}
              >
                {toLocations.map(location => (
                  <Option key={location.id} value={location.id}>
                    {location.name}
                  </Option>
                ))}
              </Select>
            </Col>
          </Row>
        </div>
      ) : (
        <div>
          <Form.Item label="Mijoz qo'shish" style={{ marginBottom: 12 }}>
            <Select
              placeholder="Mijoz tanlang"
              showSearch
              style={{ width: '100%' }}
              optionFilterProp="children"
              onChange={(val) => onAddClient(Number(val))}
              value={undefined}
            >
              {clients.map(client => (
                <Option
                  key={client.id}
                  value={client.id}
                  disabled={state.selectedClients.some(c => c.client.id === client.id)}
                >
                  {formatClientLabel(client)} ({client.number})
                </Option>
              ))}
            </Select>
          </Form.Item>

          {state.selectedClients.length > 0 ? (
            <div className="client-tabs">
              <Tabs
                activeKey={state.activeTabKey}
                onChange={onTabChange}
                type="card"
                items={clientTabs}
                onTabClick={(key) => {
                  const idx = parseInt(key, 10);
                  if (state.selectedClients[idx]) {
                    onTabClick(state.selectedClients[idx].client.id);
                  }
                }}
              />
            </div>
          ) : (
            <Empty
              description="Hali mijozlar qo'shilmagan. Yuqoridagi ro'yxatdan mijoz tanlang."
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </div>
      )}
    </Card>
  );
};

const TripAdd: React.FC<TripAddProps> = ({
  onSuccess,
  title = "Yangi reys qo'shish",
  autoCompleteToHistory = false,
}) => {
  const [form] = Form.useForm()
  const [outboundProductForm] = Form.useForm<ProductFormValues>()
  const [returnProductForm] = Form.useForm<ProductFormValues>()
  const [loading, setLoading] = useState(false)
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [cars, setCars] = useState<Car[]>([])
  const [fourgons, setFourgons] = useState<Fourgon[]>([])
  const [fetchingData, setFetchingData] = useState(true)
  const [outboundState, setOutboundState] = useState<DirectionState>(createInitialDirectionState)
  const [returnState, setReturnState] = useState<DirectionState>(createInitialDirectionState)
  const [completedClientIds, setCompletedClientIds] = useState<number[]>([])
  const [fromLocations, setFromLocations] = useState<FromLocation[]>([])
  const [toLocations, setToLocations] = useState<ToLocation[]>([])
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [selectedRaysId, setSelectedRaysId] = useState<number | null>(null)
  const { countries: apiCountries, loading: countriesLoading } = useCountries();
  const [messageApi, contextHolder] = message.useMessage();
  const [paymentClients, setPaymentClients] = useState<PaymentClientItem[]>([]);

  const getDirectionUpdater = (direction: TripDirection) =>
    direction === 'outbound' ? setOutboundState : setReturnState;

  const getDirectionProductForm = (direction: TripDirection) =>
    direction === 'outbound' ? outboundProductForm : returnProductForm;

  // Clear any saved draft when component mounts - always start fresh
  useEffect(() => {
    clearDraftFromStorage();
  }, []);

  // Save draft when direction states change, with debounce
  useEffect(() => {
    if (fetchingData) {
      return;
    }

    const hasProducts =
      outboundState.selectedClients.some(client => client.products?.length > 0) ||
      returnState.selectedClients.some(client => client.products?.length > 0);
    if (!hasProducts && !outboundState.isEmpty && !returnState.isEmpty) {
      return;
    }

    const timeoutId = setTimeout(() => {
      saveDraftToStorage({ outbound: outboundState, return: returnState });
    }, 1000);

    return () => clearTimeout(timeoutId);
  }, [outboundState, returnState, fetchingData]);

  // Kerakli ma'lumotlarni yuklash
  useEffect(() => {
    const fetchData = async () => {
      try {
        try {
          const driversRes = await axiosInstance.get(`${API_URLS.drivers}?status=driver`);
          setDrivers(driversRes.data || []);
        } catch (error) {
          console.error('Haydovchilarni yuklashda xatolik:', error);
          messageApi.error('Haydovchilarni yuklashda xatolik');
        }

        try {
          const clientsRes = await axiosInstance.get('/clients/');
          setClients(clientsRes.data || []);
        } catch (error) {
          console.error('Mijozlarni yuklashda xatolik:', error);
          messageApi.error('Mijozlarni yuklashda xatolik');
        }

        try {
          const carsRes = await axiosInstance.get(API_URLS.cars);
          setCars(carsRes.data || []);
        } catch (error) {
          console.error('Mashinalarni yuklashda xatolik:', error);
          messageApi.error('Mashinalarni yuklashda xatolik');
        }

        try {
          const fourgonsRes = await axiosInstance.get(API_URLS.vans);
          setFourgons(fourgonsRes.data || []);
        } catch (error) {
          console.error('Furgonlarni yuklashda xatolik:', error);
          messageApi.error('Furgonlarni yuklashda xatolik');
        }

        try {
          const fromLocationsRes = await fetchFromLocations();
          setFromLocations(fromLocationsRes);
        } catch (error) {
          console.error('Error loading from locations:', error);
          messageApi.error('Failed to load origin locations');
        }

        try {
          const toLocationsRes = await fetchToLocations();
          setToLocations(toLocationsRes);
        } catch (error) {
          console.error('Error loading to locations:', error);
          messageApi.error('Failed to load destination locations');
        }
      } catch (error) {
        console.error('Ma\'lumotlarni olishda xatolik:', error);
        messageApi.error('Ma\'lumotlarni olishda xatolik yuz berdi');
      } finally {
        setFetchingData(false);
      }
    }

    fetchData();
  }, [messageApi])

  // Add cleanup on component unmount and handle page navigation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const savedData = localStorage.getItem(DRAFT_TRIP_DATA_KEY);
      if (savedData) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (!loading) {
        clearDraftFromStorage();
      }
    };
  }, [loading]);

  useEffect(() => {
    if (!fetchingData) {
      const busyDrivers = drivers.filter(driver => driver.is_busy).length;
      const busyCars = cars.filter(car => car.is_busy).length;
      const busyFurgons = fourgons.filter(furgon => furgon.is_busy).length;

      if (busyDrivers > 0 || busyCars > 0 || busyFurgons > 0) {
        const messages = [];

        if (busyDrivers > 0) {
          messages.push(`Band haydovchilar: ${busyDrivers} ta`);
        }

        if (busyCars > 0) {
          messages.push(`Band mashinalar: ${busyCars} ta`);
        }

        if (busyFurgons > 0) {
          messages.push(`Band furgonlar: ${busyFurgons} ta`);
        }

        messageApi.info(messages.join(', ') + ' - bu transport vositalari boshqa reyslarga biriktirilgan.');
      }
    }
  }, [fetchingData, drivers, cars, fourgons, messageApi]);

  const handleToggleMode = (direction: TripDirection, isEmpty: boolean) => {
    getDirectionUpdater(direction)(prev => ({
      ...prev,
      isEmpty,
    }));
  };

  const handleEmptyRouteChange = (
    direction: TripDirection,
    field: 'emptyFromLocation' | 'emptyToLocation',
    value?: number
  ) => {
    getDirectionUpdater(direction)(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleAddClient = (direction: TripDirection, clientId: number) => {
    const id = Number(clientId);
    const currentState = direction === 'outbound' ? outboundState : returnState;

    if (currentState.selectedClients.some(item => item.client.id === id)) {
      messageApi.warning("Bu mijoz allaqachon tanlangan");
      return;
    }

    const client = clients.find(c => c.id === id);
    if (!client) return;

    getDirectionUpdater(direction)(prev => {
      if (prev.selectedClients.some(item => item.client.id === id)) {
        return prev;
      }
      const nextClients = [...prev.selectedClients, { client, products: [] }];
      return {
        ...prev,
        selectedClients: nextClients,
        activeTabKey: (nextClients.length - 1).toString(),
        currentClientId: id,
      };
    });
  };

  const handleRemoveClient = (direction: TripDirection, clientIndex: number) => {
    getDirectionUpdater(direction)(prev => {
      const nextClients = [...prev.selectedClients];
      nextClients.splice(clientIndex, 1);

      if (nextClients.length === 0) {
        return {
          ...prev,
          selectedClients: [],
          currentClientId: null,
          activeTabKey: '0',
        };
      }

      const activeIdx = parseInt(prev.activeTabKey, 10);
      let nextTabKey = prev.activeTabKey;
      let nextClientId = prev.currentClientId;

      if (activeIdx === clientIndex) {
        nextTabKey = '0';
        nextClientId = nextClients[0].client.id;
      } else if (activeIdx > clientIndex) {
        nextTabKey = (activeIdx - 1).toString();
      }

      return {
        ...prev,
        selectedClients: nextClients,
        activeTabKey: nextTabKey,
        currentClientId: nextClientId,
      };
    });
  };

  const handleTabChange = (direction: TripDirection, activeKey: string) => {
    getDirectionUpdater(direction)(prev => {
      const idx = parseInt(activeKey, 10);
      const nextClientId = prev.selectedClients[idx]?.client.id ?? prev.currentClientId;
      return {
        ...prev,
        activeTabKey: activeKey,
        currentClientId: nextClientId,
      };
    });
  };

  const handleTabClick = (direction: TripDirection, clientId: number) => {
    getDirectionUpdater(direction)(prev => ({
      ...prev,
      currentClientId: clientId,
    }));
  };

  const handleAddProduct = (direction: TripDirection, values: ProductFormValues) => {
    const dirState = direction === 'outbound' ? outboundState : returnState;
    const productForm = getDirectionProductForm(direction);
    const activeClientId =
      dirState.currentClientId ??
      dirState.selectedClients[parseInt(dirState.activeTabKey, 10)]?.client.id ??
      null;

    if (!activeClientId) {
      messageApi.error("Avval mijozni tanlang");
      return;
    }

    const numericPrice = Number(values.price);
    const isPriceMissing =
      values.price === null ||
      values.price === undefined ||
      String(values.price).trim() === '' ||
      Number.isNaN(numericPrice) ||
      numericPrice < 0;

    if (!values.name || isPriceMissing || !values.count) {
      messageApi.error("Mahsulot ma'lumotlarini to'liq kiriting");
      return;
    }

    const clientIndex = dirState.selectedClients.findIndex(
      item => item.client.id === activeClientId
    );

    if (clientIndex === -1) {
      messageApi.error("Tanlangan mijoz topilmadi");
      return;
    }

    const newProduct: ClientProduct = {
      tempId: generateTempId(),
      name: values.name,
      price: numericPrice,
      count: Number(values.count),
      description: values.description || '',
      from_location: values.from_location || '',
      to_location: values.to_location || '',
      clientId: activeClientId,
    };

    const existingSimilarProduct = dirState.selectedClients[clientIndex].products.some(
      product => isProductDuplicate(product, newProduct)
    );

    if (existingSimilarProduct) {
      messageApi.warning("Shunga o'xshash mahsulot allaqachon qo'shilgan");
      return;
    }

    getDirectionUpdater(direction)(prev => {
      const updatedClients = prev.selectedClients.map((clientEntry, idx) =>
        idx === clientIndex
          ? { ...clientEntry, products: [...clientEntry.products, newProduct] }
          : clientEntry
      );
      return {
        ...prev,
        selectedClients: updatedClients,
      };
    });

    productForm.resetFields();
    messageApi.success("Mahsulot muvaffaqiyatli qo'shildi");
  };

  const handleRemoveProduct = (direction: TripDirection, clientIndex: number, productIndex: number) => {
    getDirectionUpdater(direction)(prev => {
      const updatedClients = prev.selectedClients.map((clientEntry, idx) => {
        if (idx !== clientIndex) return clientEntry;
        const nextProducts = [...clientEntry.products];
        nextProducts.splice(productIndex, 1);
        return { ...clientEntry, products: nextProducts };
      });
      return {
        ...prev,
        selectedClients: updatedClients,
      };
    });
  };

  // Active direction helpers
  const activeOutboundClients = outboundState.isEmpty ? [] : outboundState.selectedClients;
  const activeReturnClients = returnState.isEmpty ? [] : returnState.selectedClients;

  const hasOutboundProducts = outboundState.selectedClients.some(client => client.products.length > 0);
  const hasReturnProducts = returnState.selectedClients.some(client => client.products.length > 0);
  const outboundValid = outboundState.isEmpty || hasOutboundProducts;
  const returnValid = returnState.isEmpty || hasReturnProducts;
  const bothEmpty = outboundState.isEmpty && returnState.isEmpty;
  const hasEmptyRoute = Boolean(
    (outboundState.emptyFromLocation || returnState.emptyFromLocation) &&
    (outboundState.emptyToLocation || returnState.emptyToLocation)
  );
  const canSubmit = outboundValid && returnValid && (!bothEmpty || hasEmptyRoute);

  const getSubmitHint = (): string | null => {
    if (!outboundValid) {
      return "Borish uchun kamida bitta mahsulot qo'shing yoki 'Bo'sh (pustoy)' ni tanlang.";
    }
    if (!returnValid) {
      return "Qaytish uchun kamida bitta mahsulot qo'shing yoki 'Bo'sh (pustoy)' ni tanlang.";
    }
    if (bothEmpty && !hasEmptyRoute) {
      return "Ikkala yo'nalish ham bo'sh bo'lganda 'Qayerdan' va 'Qayerga' manzillarini tanlang.";
    }
    return null;
  };

  // Reys qo'shish funksiyasi
  const handleTripSubmit = async (values: TripFormValues) => {
    if (!outboundValid) {
      messageApi.error("Borish uchun kamida bitta mijoz va mahsulot qo'shing yoki Bo'sh (pustoy) ni tanlang");
      return;
    }

    if (!returnValid) {
      messageApi.error("Qaytish uchun kamida bitta mijoz va mahsulot qo'shing yoki Bo'sh (pustoy) ni tanlang");
      return;
    }

    const firstOutboundProduct = activeOutboundClients.flatMap(c => c.products)[0];
    const firstReturnProduct = activeReturnClients.flatMap(c => c.products)[0];

    const firstFromLocId =
      (outboundState.isEmpty
        ? outboundState.emptyFromLocation
        : Number(firstOutboundProduct?.from_location)) ||
      (returnState.isEmpty
        ? returnState.emptyFromLocation
        : Number(firstReturnProduct?.from_location)) ||
      outboundState.emptyFromLocation ||
      returnState.emptyFromLocation ||
      null;

    const firstToLocId =
      (outboundState.isEmpty
        ? outboundState.emptyToLocation
        : Number(firstOutboundProduct?.to_location)) ||
      (returnState.isEmpty
        ? returnState.emptyToLocation
        : Number(firstReturnProduct?.to_location)) ||
      outboundState.emptyToLocation ||
      returnState.emptyToLocation ||
      null;

    if (bothEmpty && (!firstFromLocId || !firstToLocId)) {
      messageApi.error("Bo'sh reys uchun 'Qayerdan' va 'Qayerga' yo'nalishini tanlang");
      return;
    }

    // Check if selected driver is busy
    const selectedDriver = drivers.find(driver => driver.id === Number(values.driver));
    if (selectedDriver?.is_busy) {
      messageApi.error("Tanlangan haydovchi band. Iltimos, boshqa haydovchi tanlang.");
      return;
    }

    // Check if selected car is busy
    const selectedCar = cars.find(car => car.id === values.car);
    if (selectedCar?.is_busy) {
      messageApi.error("Tanlangan mashina band. Iltimos, boshqa mashina tanlang.");
      return;
    }

    // Check if selected furgon is busy
    const selectedFurgon = fourgons.find(furgon => furgon.id === values.fourgon);
    if (selectedFurgon?.is_busy) {
      messageApi.error("Tanlangan furgon band. Iltimos, boshqa furgon tanlang.");
      return;
    }

    setLoading(true);

    try {
      const createdProductMap = new Map<string, number>();
      const directionalEntries: Array<{ direction: TripDirection; entries: SelectedClientData[] }> = [
        { direction: 'outbound', entries: activeOutboundClients },
        { direction: 'return', entries: activeReturnClients },
      ];

      for (const { direction, entries } of directionalEntries) {
        const directionPrefix = direction === 'outbound' ? '[Borish]' : '[Qaytish]';
        for (const selectedClient of entries) {
          for (const product of selectedClient.products) {
            try {
              const trimmedDesc = (product.description || '').trim();
              const formattedDescription = trimmedDesc
                ? `${directionPrefix} ${trimmedDesc}`
                : directionPrefix;

              const productData: ProductCreate = {
                name: product.name,
                price: product.price,
                count: product.count,
                description: formattedDescription,
                from_location: Number(product.from_location),
                to_location: Number(product.to_location),
                client: selectedClient.client.id,
                is_total_price: true,
              };

              const createdProduct = await freightApi.createProduct(productData);
              if (product.tempId && createdProduct?.id) {
                createdProductMap.set(product.tempId, createdProduct.id);
              }
            } catch (productError) {
              console.error('Error creating product:', productError);
              messageApi.warning(`Failed to create product ${product.name} for client ${selectedClient.client.first_name}`);
            }
          }
        }
      }

      const combinedClientEntries = [...activeOutboundClients, ...activeReturnClients];
      const clientIds = Array.from(new Set(combinedClientEntries.map(entry => entry.client.id)));
      const createdProductIds = Array.from(createdProductMap.values());

      let totalPrice = 0;
      combinedClientEntries.forEach(entry => {
        entry.products.forEach(product => {
          totalPrice += Number(product.price);
        });
      });

      const fromLocName = fromLocations.find(l => l.id === firstFromLocId)?.name || '';
      const toLocName = toLocations.find(l => l.id === firstToLocId)?.name || '';

      const selectedDriverObj = drivers.find(d => Number(d.id) === Number(values.driver));
      const driverId =
        selectedDriverObj?.driver_id ||
        selectedDriverObj?.driver?.id ||
        Number(values.driver);

      const payload: Record<string, unknown> = {
        driver: driverId,
        car: Number(values.car),
        fourgon: Number(values.fourgon),
        client: clientIds,
        product_ids: createdProductIds,
        price: totalPrice,
        dr_price: values.dr_price ? Number(values.dr_price) : 0,
        dp_price: Number(values.dp_price),
        driver_expense: values.driver_expense ? Number(values.driver_expense) : 0,
        from1: fromLocName,
        to_go: toLocName,
        kilometer: Number(values.kilometer),
        dp_information: values.dp_information || '',
        count: values.count || 0,
        is_completed: false,
        client_completed: completedClientIds || [],
        is_empty_outbound: outboundState.isEmpty,
        is_empty_return: returnState.isEmpty,
      };

      if (values.created_at) {
        payload.created_at = dayjs(values.created_at).toISOString();
      }

      if (values.country) {
        payload.country = values.country;
      }

      console.log('SENDING EXACT PAYLOAD:', JSON.stringify(payload, null, 2));

      try {
        const response = await axiosInstance.post('/rays/', payload);
        const raysResponse = response.data;
        console.log('Rays created successfully:', raysResponse);

        messageApi.success('Trip created successfully');

        // Group products by unique client ID for payment modal
        const clientPaymentMap = new Map<number, { client: Client; products: ClientProduct[] }>();
        combinedClientEntries.forEach(sc => {
          if (sc.products.length === 0) return;
          const existing = clientPaymentMap.get(sc.client.id);
          if (existing) {
            existing.products.push(...sc.products);
          } else {
            clientPaymentMap.set(sc.client.id, {
              client: sc.client,
              products: [...sc.products],
            });
          }
        });

        const clientsForPayment = Array.from(clientPaymentMap.values()).map(({ client, products }) => {
          const clientExpectedTotal = products.reduce(
            (sum, product) => sum + Number(product.price || 0),
            0
          );
          return {
            ...client,
            first_name: client.company || client.first_name || 'Mijoz',
            director_name: `${client.first_name || ''} ${client.last_name || ''}`.trim(),
            total_expected_amount_uzs: clientExpectedTotal,
            total_expected_amount_usd: clientExpectedTotal,
            products,
          };
        });

        // Clear ALL data from localStorage after successful trip creation
        clearDraftFromStorage();

        // Reset all state
        form.resetFields();
        outboundProductForm.resetFields();
        returnProductForm.resetFields();
        setOutboundState(createInitialDirectionState());
        setReturnState(createInitialDirectionState());
        setCompletedClientIds([]);

        if (clientsForPayment.length > 0) {
          setPaymentClients(clientsForPayment);
          setSelectedRaysId(raysResponse.id);
          setShowPaymentModal(true);
        } else {
          if (autoCompleteToHistory && raysResponse.id) {
            try {
              await axiosInstance.post(`${API_URLS.rays}${raysResponse.id}/${API_URLS.RAYS.COMPLETE_RACE}`);
              messageApi.success("Reys muvaffaqiyatli yakunlandi va tarixga qo'shildi!");
            } catch (err: unknown) {
              console.warn("Could not auto-complete trip:", err);
              messageApi.info("Reys yaratildi.");
            }
          }
          if (onSuccess) onSuccess();
        }
      } catch (apiError: unknown) {
        const typedError = apiError as {
          response?: { status?: number; data?: { dp_currency?: string[] } };
          message?: string;
        };
        console.error('API Error:', typedError.response?.status, typedError.response?.data);
        if (typedError.response?.data?.dp_currency) {
          messageApi.error(`Currency error: ${typedError.response.data.dp_currency.join(', ')}`);
        } else {
          messageApi.error(typedError.message || 'Failed to create trip');
        }
      }
    } catch (error) {
      console.error('Submit Error:', error);
      messageApi.error(error instanceof Error ? error.message : 'Failed to create trip');
    } finally {
      setLoading(false);
    }
  };

  if (fetchingData) {
    return (
      <div className="loading-container">
        <Spin size="large" />
        <div style={{ marginTop: 16 }}>Ma`lumotlar yuklanmoqda...</div>
      </div>
    );
  }

  const totalUniqueClients = new Set([
    ...activeOutboundClients.map(c => c.client.id),
    ...activeReturnClients.map(c => c.client.id),
  ]).size;

  const totalProductsCount =
    activeOutboundClients.reduce((sum, client) => sum + client.products.length, 0) +
    activeReturnClients.reduce((sum, client) => sum + client.products.length, 0);

  const totalTripPrice =
    activeOutboundClients.reduce(
      (sum, client) => sum + client.products.reduce((pSum, p) => pSum + (Number(p.price) || 0), 0),
      0
    ) +
    activeReturnClients.reduce(
      (sum, client) => sum + client.products.reduce((pSum, p) => pSum + (Number(p.price) || 0), 0),
      0
    );

  const submitHint = getSubmitHint();

  const renderDirectionSummary = (direction: TripDirection, dirState: DirectionState) => {
    const isOutbound = direction === 'outbound';
    const label = isOutbound ? 'Borish' : 'Qaytish';
    const tagColor = isOutbound ? 'orange' : 'purple';
    const emptyText = isOutbound ? "Borishda bo'sh (pustoy)" : "Qaytishda bo'sh (pustoy)";

    if (dirState.isEmpty) {
      const fromName = fromLocations.find(l => l.id === dirState.emptyFromLocation)?.name;
      const toName = toLocations.find(l => l.id === dirState.emptyToLocation)?.name;
      return (
        <div style={{ marginBottom: 16 }}>
          <Divider orientation="left">
            <Space>
              <Text strong>{label}</Text>
              <Tag color={tagColor}>{emptyText}</Tag>
              {fromName && toName && (
                <Tag color="blue">
                  {fromName} <ArrowRightOutlined /> {toName}
                </Tag>
              )}
            </Space>
          </Divider>
        </div>
      );
    }

    if (dirState.selectedClients.length === 0) return null;

    return (
      <div style={{ marginBottom: 16 }}>
        <Divider orientation="left">
          <Space>
            <Text strong>{label}</Text>
            <Tag color="green">Yuk bilan</Tag>
          </Space>
        </Divider>

        {dirState.selectedClients.map((clientData, clientIdx) => (
          <div key={`${direction}-${clientData.client.id}`} style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8 }}>
              <Space>
                <UserOutlined />
                <Text strong>{formatClientLabel(clientData.client)}</Text>
                <Text>({clientData.client.number})</Text>
                <Tag color={clientData.products.length > 0 ? 'green' : 'red'}>
                  {clientData.products.length} mahsulot
                </Tag>
              </Space>
            </div>

            {clientData.products.length > 0 ? (
              <Table
                size="small"
                scroll={{ x: 500 }}
                dataSource={clientData.products}
                rowKey={(record) => record.tempId}
                columns={[
                  {
                    title: 'Mahsulot nomi',
                    dataIndex: 'name',
                    key: 'name',
                    ellipsis: true,
                    render: (name) => <span style={{ fontWeight: 500 }}>{name}</span>,
                  },
                  {
                    title: 'Narxi',
                    dataIndex: 'price',
                    key: 'price',
                    align: 'right',
                    width: 130,
                    render: (price) => <span style={{ whiteSpace: 'nowrap' }}>{Number(price).toLocaleString()} so&apos;m</span>,
                  },
                  {
                    title: 'Kubi',
                    dataIndex: 'count',
                    key: 'count',
                    align: 'center',
                    width: 80,
                    render: (count) => <span style={{ whiteSpace: 'nowrap' }}>{count}</span>,
                  },
                  {
                    title: 'Umumiy',
                    key: 'total',
                    align: 'right',
                    width: 140,
                    render: (_, record) => <span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{Number(record.price).toLocaleString()} so&apos;m</span>,
                  },
                  {
                    title: 'Amallar',
                    key: 'action',
                    align: 'center',
                    width: 75,
                    render: (_, _record, productIndex) => (
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => handleRemoveProduct(direction, clientIdx, productIndex)}
                      >
                        O`chirish
                      </Button>
                    ),
                  },
                ]}
                pagination={false}
                summary={(pageData) => {
                  const totalPrice = pageData.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
                  const totalCount = pageData.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
                  return (
                    <Table.Summary.Row style={{ background: '#fafafa', fontWeight: 600 }}>
                      <Table.Summary.Cell index={0} colSpan={2}>
                        <Text strong style={{ whiteSpace: 'nowrap' }}>Jami:</Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={2} align="center">
                        <Text strong style={{ whiteSpace: 'nowrap' }}>{totalCount}</Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={3} align="right">
                        <Text strong style={{ whiteSpace: 'nowrap', color: '#1677ff' }}>
                          {totalPrice.toLocaleString()} so&apos;m
                        </Text>
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={4} />
                    </Table.Summary.Row>
                  );
                }}
              />
            ) : (
              <Empty description="Hali mahsulot qo'shilmagan" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </div>
        ))}
      </div>
    );
  };

  const showSummaryCard =
    outboundState.isEmpty ||
    returnState.isEmpty ||
    outboundState.selectedClients.length > 0 ||
    returnState.selectedClients.length > 0;

  return (
    <div className="trip-form-container">
      {contextHolder}
      <Card title={title}>
        {autoCompleteToHistory && (
          <Alert
            message="Eski reysni kiritish"
            description="Ushbu reys yaratilgach, to'g'ridan-to'g'ri reyslar tarixiga qo'shiladi va yakunlanadi. Yaratish sanasi va vaqtini o'tmishdagi sana qilib kiritishingiz mumkin."
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        <Row gutter={[24, 24]}>
          <Col span={24} lg={11} xl={10}>
            <Card title="Asosiy ma'lumotlar" variant="borderless">
              <Form
                form={form}
                name="trip-form"
                layout="vertical"
                onFinish={handleTripSubmit}
                validateMessages={{
                  required: '${label} kiritilishi shart!',
                  types: {
                    number: '${label} raqam bo\'lishi kerak!',
                  },
                }}
                initialValues={{
                  count: 0,
                  is_completed: false,
                }}
              >
                <Row gutter={[12, 12]}>
                  <Col span={24}>
                    <Form.Item
                      name="driver"
                      label="Haydovchi"
                      rules={[
                        { required: true },
                        { type: 'number', transform: (value) => Number(value) },
                      ]}
                    >
                      <Select placeholder="Haydovchi tanlang">
                        {drivers.map(driver => (
                          <Option
                            key={driver.id}
                            value={Number(driver.id)}
                            disabled={driver.is_busy}
                          >
                            {driver.fullname}
                            {driver.is_busy && <Tag color="red" style={{ marginLeft: 8 }}>Band</Tag>}
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </Col>

                  <Col span={12}>
                    <Form.Item
                      name="car"
                      label="Mashina"
                      rules={[{ required: true, message: 'Mashinani tanlang!' }]}
                    >
                      <Select placeholder="Mashina tanlang">
                        {cars.map(car => (
                          <Option
                            key={car.id}
                            value={car.id}
                            disabled={car.is_busy}
                          >
                            {car.car_number} || <Tag>{car.name}</Tag>
                            {car.is_busy && <Tag color="red" style={{ marginLeft: 8 }}>Band</Tag>}
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </Col>

                  <Col span={12}>
                    <Form.Item
                      name="fourgon"
                      label="Furgon"
                      rules={[{ required: true, message: 'Furgonni tanlang!' }]}
                    >
                      <Select placeholder="Furgon tanlang">
                        {fourgons.map(fourgon => (
                          <Option
                            key={fourgon.id}
                            value={fourgon.id}
                            disabled={fourgon.is_busy}
                          >
                            {fourgon.number}
                            {fourgon.is_busy && <Tag color="red" style={{ marginLeft: 8 }}>Band</Tag>}
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </Col>
                </Row>

                <Row gutter={[12, 12]}>
                  <Col span={12}>
                    <Form.Item
                      name="dp_price"
                      label="Haydovchiga to'lov (so'mda)"
                      rules={[{ required: true, message: "Haydovchiga to'lovni kiriting!" }]}
                    >
                      <InputNumber
                        min={0}
                        style={{ width: '100%' }}
                        formatter={formatNumberInput}
                        parser={parseNumberInput}
                      />
                    </Form.Item>
                  </Col>

                  <Col span={12}>
                    <Form.Item
                      name="driver_expense"
                      label="Haydovchining xarajatlari"
                    >
                      <InputNumber
                        min={0}
                        style={{ width: '100%' }}
                        formatter={formatNumberInput}
                        parser={parseNumberInput}
                      />
                    </Form.Item>
                  </Col>
                </Row>

                <Row gutter={[12, 12]}>
                  <Col span={8}>
                    <Form.Item
                      name="kilometer"
                      label="Kilometer"
                      rules={[{ required: true, message: "Kilometrni kiriting!" }]}
                    >
                      <InputNumber
                        placeholder="Kilometr"
                        min={0}
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                  </Col>

                  <Col span={8}>
                    <Form.Item
                      name="count"
                      label="Soni"
                    >
                      <InputNumber
                        placeholder="Soni"
                        min={0}
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                  </Col>

                  <Col span={8}>
                    <Form.Item
                      name="country"
                      label="Davlat"
                      rules={[{ required: true, message: 'Davlatni tanlang' }]}
                    >
                      {countriesLoading ? (
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <Spin size="small" style={{ marginRight: 8 }} />
                          <span>Davlatlar yuklanmoqda...</span>
                        </div>
                      ) : (
                        <Select
                          placeholder="Davlatni tanlang"
                          allowClear
                          style={{ width: '100%' }}
                        >
                          {apiCountries.map(country => (
                            <Option key={country.id} value={country.id}>
                              {country.name}
                            </Option>
                          ))}
                        </Select>
                      )}
                    </Form.Item>
                  </Col>
                </Row>

                <Row gutter={[12, 12]}>
                  <Col span={24}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        padding: '8px 12px',
                        background: '#fafafa',
                        border: '1px solid #f0f0f0',
                        borderRadius: 6,
                        marginBottom: 16,
                      }}
                    >
                      <Space size={6}>
                        <Text type="secondary">Borish:</Text>
                        <Tag color={outboundState.isEmpty ? 'orange' : 'green'} style={{ margin: 0 }}>
                          {outboundState.isEmpty ? "Bo'sh (pustoy)" : 'Yuk bilan'}
                        </Tag>
                      </Space>
                      <Space size={6}>
                        <Text type="secondary">Qaytish:</Text>
                        <Tag color={returnState.isEmpty ? 'purple' : 'green'} style={{ margin: 0 }}>
                          {returnState.isEmpty ? "Bo'sh (pustoy)" : 'Yuk bilan'}
                        </Tag>
                      </Space>
                    </div>
                  </Col>
                </Row>

                <Row gutter={[12, 12]}>
                  <Col span={24}>
                    <Form.Item
                      name="created_at"
                      label="Yaratish sanasi va vaqti (Ixtiyoriy)"
                      tooltip="Agar bo'sh qoldirilsa, avtomatik joriy sana va vaqt saqlanadi"
                    >
                      <DatePicker
                        showTime={{ format: 'HH:mm' }}
                        format="YYYY-MM-DD HH:mm"
                        placeholder="Sana va vaqtni tanlang (bo'sh = hozirgi vaqt)"
                        style={{ width: '100%' }}
                        allowClear
                      />
                    </Form.Item>
                  </Col>
                </Row>

                <Row gutter={[12, 12]}>
                  <Col span={24}>
                    <Form.Item
                      name="dp_information"
                      label="Qo'shimcha ma'lumotlar"
                    >
                      <TextArea
                        placeholder="Qo'shimcha ma'lumotlar"
                        rows={2}
                      />
                    </Form.Item>
                  </Col>
                </Row>

                {submitHint && (
                  <Alert
                    type="warning"
                    showIcon
                    message={submitHint}
                    style={{ marginBottom: 12 }}
                  />
                )}

                <Form.Item>
                  <Button
                    type="primary"
                    htmlType="submit"
                    icon={<PlusOutlined />}
                    loading={loading}
                    block
                    size="large"
                    disabled={!canSubmit}
                    style={autoCompleteToHistory ? { background: '#52c41a', borderColor: '#52c41a' } : {}}
                  >
                    {autoCompleteToHistory ? "Eski reysni tarixga saqlash" : "Reys qo`shish"}
                  </Button>
                </Form.Item>
              </Form>

              <Card
                title="Transport holati"
                size="small"
                style={{ marginTop: '16px', background: '#fafafa' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span>Mashinalar:</span>
                  <div>
                    <Tag color="green">{cars.filter(car => !car.is_busy).length} ta</Tag> mavjud
                    {cars.filter(car => car.is_busy).length > 0 && (
                      <>, <Tag color="red">{cars.filter(car => car.is_busy).length} ta</Tag> band</>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Furgonlar:</span>
                  <div>
                    <Tag color="green">{fourgons.filter(furgon => !furgon.is_busy).length} ta</Tag> mavjud
                    {fourgons.filter(furgon => furgon.is_busy).length > 0 && (
                      <>, <Tag color="red">{fourgons.filter(furgon => furgon.is_busy).length} ta</Tag> band</>
                    )}
                  </div>
                </div>
              </Card>
            </Card>
          </Col>

          <Col span={24} lg={13} xl={14}>
            <TripDirectionCard
              direction="outbound"
              title="Borish"
              emptyTagColor="orange"
              emptyBadgeText="Borishda pustoy"
              requireEmptyRoute={bothEmpty}
              state={outboundState}
              productForm={outboundProductForm}
              clients={clients}
              fromLocations={fromLocations}
              toLocations={toLocations}
              onToggleMode={(isEmpty) => handleToggleMode('outbound', isEmpty)}
              onEmptyRouteChange={(field, value) => handleEmptyRouteChange('outbound', field, value)}
              onAddClient={(clientId) => handleAddClient('outbound', clientId)}
              onRemoveClient={(idx) => handleRemoveClient('outbound', idx)}
              onTabChange={(key) => handleTabChange('outbound', key)}
              onTabClick={(clientId) => handleTabClick('outbound', clientId)}
              onAddProduct={(vals) => handleAddProduct('outbound', vals)}
              onRemoveProduct={(cIdx, pIdx) => handleRemoveProduct('outbound', cIdx, pIdx)}
            />

            <TripDirectionCard
              direction="return"
              title="Qaytish"
              emptyTagColor="purple"
              emptyBadgeText="Qaytishda pustoy"
              requireEmptyRoute={bothEmpty && !(outboundState.emptyFromLocation && outboundState.emptyToLocation)}
              state={returnState}
              productForm={returnProductForm}
              clients={clients}
              fromLocations={fromLocations}
              toLocations={toLocations}
              onToggleMode={(isEmpty) => handleToggleMode('return', isEmpty)}
              onEmptyRouteChange={(field, value) => handleEmptyRouteChange('return', field, value)}
              onAddClient={(clientId) => handleAddClient('return', clientId)}
              onRemoveClient={(idx) => handleRemoveClient('return', idx)}
              onTabChange={(key) => handleTabChange('return', key)}
              onTabClick={(clientId) => handleTabClick('return', clientId)}
              onAddProduct={(vals) => handleAddProduct('return', vals)}
              onRemoveProduct={(cIdx, pIdx) => handleRemoveProduct('return', cIdx, pIdx)}
            />
          </Col>
        </Row>

        {showSummaryCard && (
          <Card title="Barcha tanlangan yo'nalishlar, mijozlar va mahsulotlar" style={{ marginTop: 16 }}>
            {renderDirectionSummary('outbound', outboundState)}
            {renderDirectionSummary('return', returnState)}

            <Divider orientation="left">Jami ma`lumotlar</Divider>
            <Row gutter={[16, 16]}>
              <Col span={24} sm={8}>
                <Card>
                  <Statistic
                    title="Mijozlar soni"
                    value={totalUniqueClients}
                    prefix={<UserOutlined />}
                  />
                </Card>
              </Col>
              <Col span={24} sm={8}>
                <Card>
                  <Statistic
                    title="Mahsulotlar soni"
                    value={totalProductsCount}
                    prefix={<ShoppingCartOutlined />}
                  />
                </Card>
              </Col>
              <Col span={24} sm={8}>
                <Card>
                  <Statistic
                    title="Umumiy summa"
                    value={`${totalTripPrice.toLocaleString()} so'm`}
                  />
                </Card>
              </Col>
            </Row>
          </Card>
        )}
      </Card>

      <ClientPayment
        raysId={selectedRaysId!}
        open={showPaymentModal}
        initialClients={paymentClients}
        onClose={async () => {
          const tripId = selectedRaysId;
          setShowPaymentModal(false);
          setSelectedRaysId(null);
          setPaymentClients([]);

          if (autoCompleteToHistory && tripId) {
            try {
              await axiosInstance.post(`${API_URLS.rays}${tripId}/${API_URLS.RAYS.COMPLETE_RACE}`);
              messageApi.success("Eski reys muvaffaqiyatli yakunlandi va tarixga qo'shildi!");
            } catch (err: unknown) {
              console.warn("Could not auto-complete trip:", err);
              messageApi.info("Reys yaratildi. To'lov to'liq tasdiqlangach, uni reyslar bo'limidan yakunlashingiz mumkin.");
            }
          }

          if (onSuccess) onSuccess();
        }}
      />
    </div>
  )
}

function Statistic({ title, value, prefix, suffix }: { title: string, value: string | number, prefix?: React.ReactNode, suffix?: string }) {
  return (
    <div className="statistic">
      <div className="statistic-title">{title}</div>
      <div className="statistic-content">
        {prefix && <span className="statistic-prefix">{prefix}</span>}
        <span className="statistic-value">{value}</span>
        {suffix && <span className="statistic-suffix">{suffix}</span>}
      </div>
    </div>
  );
}

export default TripAdd
