import { Table, Space, Tag, Button, Typography, Card, Badge, Empty, Modal, Alert, Checkbox, Input, Spin, Divider, message } from 'antd'
import type { Breakpoint } from 'antd'
import { CheckCircleOutlined, EnvironmentOutlined, DollarOutlined, UserOutlined, CarFilled, WarningOutlined, CheckOutlined, WalletOutlined, PhoneOutlined, CarOutlined, ShopOutlined, ReloadOutlined, UnorderedListOutlined, PlusOutlined } from '@ant-design/icons'
import React, { useState } from 'react'
import AddCargoModal from './AddCargoModal'
import { RaysResponseType } from '@/modules/accounting/types/freight'
import { formatCurrency } from '@/utils/formatCurrency'
import { API_URLS } from '@/api/apiConfig'
import { completeRace, CompleteRacePayload } from '@/modules/accounting/api/freight/freightapi'
import { cashApi } from '@/modules/accounting/api/cash/cashApi'
import { Cash, RaysClientsMap } from '@/modules/accounting/types/cash.types'
import axiosInstance from '@/api/axiosInstance'
import dayjs from 'dayjs'
import { useQueryClient } from '@tanstack/react-query'

const { Text, Paragraph, Title } = Typography;

interface CompleteClientState {
  clientId: number;
  displayName: string;
  directorName?: string;
  expectedUzs: number;
  confirmedPaidUzs: number;
  pendingPaidUzs: number;
  remainingUzs: number;
  hasConfirmedDebt: boolean;
  pendingTxs: Cash[];
  deferToDebt: boolean;
  comment: string;
}

const completeRaceWithAllClients = async (tripId: number, payload?: CompleteRacePayload) => {
  try {
    return await completeRace(tripId, payload);
  } catch (error: any) {
    console.error('Reysni yakunlashda xatolik:', error);
    throw error;
  }
};
const extractErrorMessage = (error: any): string => {
  const errorData = error?.response?.data;
  if (!errorData) {
    if (error?.message) return String(error.message);
    return 'Aloqa xatoligi: Backend bilan bog\'lanishda xatolik yuz berdi';
  }

  // Handle direct error string or object with 'error' or 'detail' key
  const rawError = errorData.error || errorData.detail || (typeof errorData === 'string' ? errorData : null);

  if (rawError) {
    let errorText = String(rawError);

    // Check for the specific structure: "ErrorDetail(string='...', code='...')"
    const matches = errorText.match(/string='(.+?)'/);
    if (matches) {
      errorText = matches[1];
    }

    // Translation logic for common Russian error messages from backend
    if (errorText.includes('не оплатил или не оформил долг')) {
      const clientMatches = errorText.match(/Клиент\s+(.+?)\s+не/i);
      const clientName = clientMatches ? clientMatches[1] : 'Mijoz';
      return `"${clientName}" to'lov qilmagan yoki qarzni rasmiylashtirmagan. Iltimos, avval to'lovni bog'lang yoki qarz yozing.`;
    }

    return errorText;
  }

  // Handle object-based validation errors (e.g., { "rays_id": ["This field is required."] })
  if (typeof errorData === 'object') {
    const firstError = Object.values(errorData)[0];
    if (Array.isArray(firstError)) return firstError[0];
    if (typeof firstError === 'string') return firstError;
  }

  return 'Reysni yakunlashda noma\'lum xatolik yuz berdi';
};

const TripTable = ({
  trips = [],
  pagination = true,
  limit,
  loading = false,
  viewMode = 'table',
  onDriverPayment,
  onReturnAdvance,
}: {
  trips: RaysResponseType[]
  pagination?: boolean
  limit?: number
  loading?: boolean
  viewMode?: 'table' | 'card'
  readOnly?: boolean
  onDriverPayment?: (tripId: number) => void
  onReturnAdvance?: (tripId: number) => void
}) => {
  const queryClient = useQueryClient()
  const [completingTripId, setCompletingTripId] = useState<number | null>(null)
  const [errorModalVisible, setErrorModalVisible] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successModalVisible, setSuccessModalVisible] = useState(false)
  const [completedTripId, setCompletedTripId] = useState<number | null>(null)
  const [completedSnapshot, setCompletedSnapshot] = useState<{
    trip: RaysResponseType;
    deferredCount: number;
    deferredTotalUzs: number;
  } | null>(null)

  // Complete-race settlement modal state
  const [completeModalVisible, setCompleteModalVisible] = useState(false)
  const [completeModalLoading, setCompleteModalLoading] = useState(false)
  const [selectedCompleteTrip, setSelectedCompleteTrip] = useState<RaysResponseType | null>(null)
  const [clientStates, setClientStates] = useState<CompleteClientState[]>([])
  const [confirmingTxId, setConfirmingTxId] = useState<number | null>(null)
  const [addCargoModalVisible, setAddCargoModalVisible] = useState(false)
  const [selectedAddCargoTrip, setSelectedAddCargoTrip] = useState<RaysResponseType | null>(null)

  // Reyslar ro'yxatini saralash va cheklash
  const displayTrips = limit
    ? [...trips].slice(-limit).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    : [...trips].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  const getStatusColor = (isCompleted: boolean): string => {
    if (isCompleted) return 'green'
    return 'blue'
  }

  const getStatusText = (isCompleted: boolean): string => {
    if (isCompleted) return 'BAJARILGAN'
    return 'YO\'LDA'
  }

  const getTripCompletionStatus = (trip: RaysResponseType): boolean => {
    return Boolean(trip.is_completed);
  }
  const loadCompleteModalData = async (
    trip: RaysResponseType,
    previousStates?: CompleteClientState[]
  ) => {
    setCompleteModalLoading(true);
    try {
      const [mapRes, cashRes] = await Promise.allSettled([
        cashApi.getRaysClientsMap(),
        axiosInstance.get(`/casa/?rays=${trip.id}`)
      ]);

      const raysMaps: RaysClientsMap[] =
        mapRes.status === 'fulfilled'
          ? (Array.isArray(mapRes.value) ? mapRes.value : ((mapRes.value as any)?.results || []))
          : [];
      const raysMapEntry = raysMaps.find((m) => m.rays_id === trip.id);

      const rawCashList: Cash[] =
        cashRes.status === 'fulfilled'
          ? (Array.isArray(cashRes.value.data) ? cashRes.value.data : (cashRes.value.data?.results || []))
          : [];
      const tripCashList = rawCashList.filter(
        (tx) => tx.rays === trip.id || tx.rays_id === trip.id
      );

      const tripClients = Array.isArray(trip.client) ? trip.client : [];
      const mapClients = raysMapEntry?.clients || [];

      const uniqueClientIds = Array.from(
        new Set([
          ...tripClients.map((c: any) => c.id),
          ...mapClients.map((c) => c.id),
        ].filter(Boolean))
      );

      const states: CompleteClientState[] = uniqueClientIds.map((clientId) => {
        const tripClient: any = tripClients.find((c: any) => c.id === clientId);
        const mapClient = mapClients.find((c) => c.id === clientId);
        const prev = previousStates?.find((p) => p.clientId === clientId);

        const companyRaw = (mapClient?.company && mapClient.company !== '-' ? mapClient.company : '') || tripClient?.company || '';
        const personRaw = mapClient?.first_name || tripClient?.name || '';
        const displayName = companyRaw.trim() || personRaw.trim() || `Mijoz #${clientId}`;
        const directorName =
          companyRaw.trim() && personRaw.trim() && companyRaw.trim().toLowerCase() !== personRaw.trim().toLowerCase()
            ? personRaw.trim()
            : undefined;

        const productsFallbackSum = Array.isArray(tripClient?.products)
          ? tripClient.products.reduce((sum: number, p: any) => sum + Number(p.price_in_usd ?? p.price ?? 0), 0)
          : 0;

        const expectedUzs = Math.round(
          Number(
            mapClient?.total_expected_amount_uzs ??
            mapClient?.total_expected_amount_usd ??
            productsFallbackSum
          )
        );

        const clientCashTxs = tripCashList.filter((tx) => tx.client === clientId);
        const pendingTxs = clientCashTxs.filter(
          (tx) => tx.status === 'pending' && Number(tx.amount || 0) > 0
        );
        const pendingFromTxs = pendingTxs.reduce((s, tx) => s + Number(tx.amount || 0), 0);
        const confirmedFromTxs = clientCashTxs
          .filter((tx) => tx.status === 'confirmed')
          .reduce((s, tx) => s + Number(tx.amount || 0), 0);

        const confirmedPaidUzs = Math.round(
          Number(mapClient?.casa_paid_uzs ?? mapClient?.casa_paid ?? confirmedFromTxs)
        );
        const pendingPaidUzs = Math.round(
          Number(mapClient?.pending_paid_uzs ?? pendingFromTxs)
        );
        const remainingUzs = Math.max(
          0,
          Math.round(
            Number(
              mapClient?.total_remaining_uzs ??
              mapClient?.total_remaining_usd ??
              Math.max(0, expectedUzs - confirmedPaidUzs)
            )
          )
        );
        const hasConfirmedDebt =
          Boolean(mapClient?.has_confirmed_debt) ||
          clientCashTxs.some((tx) => tx.is_debt && (tx.status === 'confirmed' || Number(tx.amount || 0) === 0));

        const defaultDefer =
          remainingUzs > 0 && !hasConfirmedDebt && pendingPaidUzs < remainingUzs;

        return {
          clientId,
          displayName,
          directorName,
          expectedUzs,
          confirmedPaidUzs,
          pendingPaidUzs,
          remainingUzs,
          hasConfirmedDebt,
          pendingTxs,
          deferToDebt: prev ? prev.deferToDebt : defaultDefer,
          comment: prev ? prev.comment : '',
        };
      });

      setClientStates(states);
    } catch (error) {
      console.error('Error loading completion modal data:', error);
      message.error("Mijozlar to'lov holatini yuklashda xatolik yuz berdi");
    } finally {
      setCompleteModalLoading(false);
    }
  };

  const openCompleteModal = (trip: RaysResponseType) => {
    setSelectedCompleteTrip(trip);
    setClientStates([]);
    setCompleteModalVisible(true);
    loadCompleteModalData(trip);
  };

  const handleConfirmPendingInModal = async (txId: number) => {
    if (!selectedCompleteTrip) return;
    setConfirmingTxId(txId);
    try {
      await cashApi.confirmCashTransaction(txId);
      message.success("To'lov kassada tasdiqlandi");
      await loadCompleteModalData(selectedCompleteTrip, clientStates);
      queryClient.invalidateQueries();
    } catch (error: any) {
      console.error('Error confirming pending tx:', error);
      message.error(extractErrorMessage(error));
    } finally {
      setConfirmingTxId(null);
    }
  };

  const handleCompleteRace = async () => {
    if (!selectedCompleteTrip) return;
    const trip = selectedCompleteTrip;
    const deferredClients = clientStates
      .filter((c) => c.remainingUzs > 0 && !c.hasConfirmedDebt && c.deferToDebt)
      .map((c) => ({
        client_id: c.clientId,
        ...(c.expectedUzs > 0 ? { expected_amount: c.expectedUzs } : {}),
        ...(c.comment.trim() ? { comment: c.comment.trim() } : {}),
      }));

    const deferredTotalUzs = clientStates
      .filter((c) => c.remainingUzs > 0 && !c.hasConfirmedDebt && c.deferToDebt)
      .reduce((sum, c) => sum + c.remainingUzs, 0);

    setCompletingTripId(trip.id);
    try {
      await completeRaceWithAllClients(trip.id, { deferred_clients: deferredClients });
      setCompletedTripId(trip.id);
      setCompletedSnapshot({
        trip,
        deferredCount: deferredClients.length,
        deferredTotalUzs,
      });
      setCompleteModalVisible(false);
      setSelectedCompleteTrip(null);
      queryClient.invalidateQueries();
      setSuccessModalVisible(true);
    } catch (error: any) {
      console.error('Reysni yakunlashda xatolik:', error);
      const userFriendlyError = extractErrorMessage(error);
      setErrorMessage(userFriendlyError);
      setErrorModalVisible(true);
    } finally {
      setCompletingTripId(null);
    }
  };

  // Close error modal
  const handleCloseErrorModal = () => {
    setErrorModalVisible(false);
    queryClient.invalidateQueries();
  };

  // Close success modal
  const handleCloseSuccessModal = () => {
    setSuccessModalVisible(false);
    setCompletedSnapshot(null);
    queryClient.invalidateQueries();
  };

  const tripColumns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      responsive: ['sm'] as Breakpoint[],
    },
    {
      title: 'Sana',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (date: string) => dayjs(date).format('DD.MM.YYYY HH:mm'),
    },
    {
      title: "Haydovchi",
      key: 'driver',
      render: (_: any, record: RaysResponseType) => {
        const driverInfo = record.driver;
        return (
          <div>
            <Text strong>{driverInfo ? driverInfo.fullname : 'Haydovchi topilmadi'}</Text>
            {driverInfo && (
              <div style={{ fontSize: '12px', color: '#666' }}>
                <PhoneOutlined /> {driverInfo.phone}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: "Mashina",
      key: 'car',
      render: (_: any, record: RaysResponseType) => (
        <div>
          <Text>{record.car ? `${record.car.name || record.car.model || 'Mashina'}` : 'Mashina kiritilmagan'}</Text>
          {record.car && (
            <div style={{ fontSize: '12px', color: '#666' }}>
              <CarOutlined /> {record.car.car_number || record.car.number || 'n/a'}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Furgon / Holat",
      key: 'fourgon',
      render: (_: any, record: RaysResponseType) => (
        <div>
          <Text>{record.fourgon ? `${record.fourgon.name}` : 'Furgon kiritilmagan'}</Text>
          {record.fourgon && (
            <div style={{ fontSize: '12px', color: '#666' }}>
              <CarOutlined /> {record.fourgon.number}
            </div>
          )}
          {record.is_empty_outbound && (
            <div><Tag color="orange" style={{ fontSize: '11px', marginTop: 4 }}>Borishda pustoy</Tag></div>
          )}
          {record.is_empty_return && (
            <div><Tag color="purple" style={{ fontSize: '11px', marginTop: 4 }}>Qaytishda pustoy</Tag></div>
          )}
        </div>
      ),
    },
    {
      title: "Mijozlar va Mahsulotlar",
      key: 'client',
      width: 300,
      render: (_: any, record: RaysResponseType) => {
        if (!record.client || record.client.length === 0) {
          return <Text type="secondary">Mijoz topilmadi</Text>;
        }

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {record.client.map((clientObj: any, index: number) => (
              <div
                key={clientObj.id || index}
                style={{
                  padding: '8px',
                  background: '#f9f9f9',
                  borderRadius: '6px',
                  border: '1px solid #eee'
                }}
              >
                <div style={{ marginBottom: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text strong style={{ color: '#1890ff' }}>{clientObj.company}</Text>
                  <Tag color="cyan" style={{ fontSize: '10px' }}>{clientObj.products?.length || 0} mahsulot</Tag>
                </div>

                {clientObj.products && clientObj.products.length > 0 ? (
                  <div style={{ fontSize: '11px', color: '#555', paddingLeft: '4px', borderLeft: '2px solid #1890ff' }}>
                    {clientObj.products.map((prod: any, pIndex: number) => (
                      <div key={prod.id || pIndex} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>• {prod.name} x{prod.count}</span>
                        <Text type="secondary" style={{ fontSize: '10px' }}>{formatCurrency(prod.price)}</Text>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Text type="secondary" style={{ fontSize: '10px' }}>Mahsulotlar yo'q</Text>
                )}

                <div style={{ fontSize: '10px', color: '#999', marginTop: '4px' }}>
                  <UserOutlined /> {clientObj.name} | <PhoneOutlined /> {clientObj.phone}
                </div>
              </div>
            ))}
          </div>
        );
      },
    },
    {
      title: 'Masofa',
      dataIndex: 'kilometer',
      key: 'kilometer',
      render: (km: number) => `${km} km`,
      responsive: ['md'] as Breakpoint[],
    },
    {
      title: 'Narxi',
      key: 'price',
      render: (_: any, record: RaysResponseType) => {
        return formatCurrency(record.price);
      },
    },
    {
      title: "Haydovchining xarajatlari",
      key: 'driver_expense',
      render: (_: any, record: RaysResponseType) => {
        // driver_expense is typically in local currency (so'm), no need to convert using custom rate unless specified
        return formatCurrency(record.driver_expense || 0);
      },
    },
    {
      title: "Qo'shimcha xarajat",
      key: 'dr_price',
      render: (_: any, record: RaysResponseType) => {
        return formatCurrency(record.dr_price);
      },
    },
    {
      title: "Haydovchiga to'lov",
      key: 'dp_price',
      render: (_: any, record: RaysResponseType) => {
        return formatCurrency(record.dp_price);
      },
    },
    {
      title: 'Soni',
      dataIndex: 'count',
      key: 'count',
      render: (count: number) => count || '-',
      responsive: ['lg'] as Breakpoint[],
    },
    {
      title: 'Status',
      key: 'status',
      render: (_: any, record: RaysResponseType) => {
        const isCompleted = getTripCompletionStatus(record);
        return (
          <Tag color={getStatusColor(isCompleted)}>{getStatusText(isCompleted)}</Tag>
        );
      },
    },
    {
      title: 'Amallar',
      key: 'actions',
      render: (_, record) => (
        <Space>
          <Button
            type="primary"
            size="small"
            onClick={() => window.location.href = `/modules/accounting/freight/${record.id}`}
          >
            Batafsil
          </Button>

          {/* Yangi reysni yakunlash tugmasi */}
          {!record.is_completed && (
            <>
              <Button
                type="default"
                size="small"
                icon={<PlusOutlined />}
                style={{ color: '#52c41a', borderColor: '#52c41a' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedAddCargoTrip(record);
                  setAddCargoModalVisible(true);
                }}
              >
                Yuk qo&apos;shish
              </Button>
              <Button
                type="primary"
                size="small"
                danger
                loading={completingTripId === record.id}
                icon={<CheckCircleOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  openCompleteModal(record);
                }}
              >
                Yakunlash
              </Button>
              {onDriverPayment && (
                <Button
                  type="default"
                  size="small"
                  icon={<WalletOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDriverPayment(record.id);
                  }}
                >
                  To`lov!
                </Button>
              )}
              {onReturnAdvance && (
                <Button
                  type="default"
                  size="small"
                  icon={<ReloadOutlined />}
                  style={{ color: '#faad14', borderColor: '#faad14' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReturnAdvance(record.id);
                  }}
                >
                  Qaytarish!
                </Button>
              )}
            </>
          )}
        </Space>
      ),
    },
  ]

  // Card View Component
  const TripCardView = () => {
    if (displayTrips.length === 0) {
      return <Empty description="Reyslar mavjud emas" />
    }

    const navigateToTripDetails = (tripId: number) => {
      window.location.href = `/modules/accounting/freight/${tripId}`;
    };

    return (
      <div className="trip-cards" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
        gap: '16px',
        padding: '16px'
      }}>
        {displayTrips.map(trip => {
          const isCompleted = getTripCompletionStatus(trip);
          const driverInfo = trip.client.length > 0 ? trip.client[0] : null;

          return (
            <Card
              key={trip.id}
              className="trip-card"
              title={
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Reys #{trip.id}</span>
                  <Tag color={getStatusColor(isCompleted)}>{getStatusText(isCompleted)}</Tag>
                </div>
              }
              variant="borderless"
              style={{
                cursor: 'pointer',
                borderRadius: '8px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
              }}
              onClick={() => navigateToTripDetails(trip.id)}
            >
              <div className="trip-card-content">
                <Paragraph className="route-info">
                  <EnvironmentOutlined /> {trip.from1} → {trip.to_go} ({trip.kilometer} km)
                </Paragraph>

                <div className="driver-info" style={{ padding: '8px 0', borderBottom: '1px solid #eee', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <UserOutlined style={{ fontSize: 18, color: '#1890ff' }} />
                    <span style={{ fontWeight: 600, fontSize: 15 }}>
                      {trip.driver ? trip.driver.fullname : 'Haydovchi kiritilmagan'}
                    </span>
                  </div>
                  {trip.driver && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 26 }}>
                      <PhoneOutlined style={{ color: '#888', fontSize: 14 }} />
                      <a href={`tel:${trip.driver.phone}`} style={{ color: '#888', fontSize: 13 }}>{trip.driver.phone}</a>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, width: '100%' }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: '#f6ffed',
                    border: '1px solid #b7eb8f',
                    borderRadius: 6,
                    padding: '4px 10px',
                    minWidth: 0,
                    width: '100%'
                  }}>
                    <CarFilled style={{ color: '#52c41a', marginRight: 6, fontSize: 18 }} />
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: 500, fontSize: 14 }}>
                        {trip.car ? trip.car.name : 'Mashina kiritilmagan'}
                      </span>
                      {trip.car && (
                        <span style={{ fontSize: 12, color: '#666' }}>
                        {trip.car.car_number || trip.car.number || 'n/a'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: '#fffbe6',
                    border: '1px solid #ffe58f',
                    borderRadius: 6,
                    padding: '4px 10px',
                    minWidth: 0,
                    width: '100%'
                  }}>
                    <i className="icon-truck" style={{ color: '#faad14', marginRight: 6, fontSize: 18 }} />
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: 500, fontSize: 14 }}>
                        {trip.fourgon ? trip.fourgon.name : 'Furgon kiritilmagan'}
                      </span>
                      {trip.fourgon && (
                        <span style={{ fontSize: 12, color: '#666' }}>
                          {trip.fourgon.number}
                        </span>
                      )}
                    </div>
                  </div>

                  {(trip.is_empty_outbound || trip.is_empty_return) && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                      {trip.is_empty_outbound && <Tag color="orange" style={{ margin: 0, fontSize: '11px' }}>Borishda pustoy</Tag>}
                      {trip.is_empty_return && <Tag color="purple" style={{ margin: 0, fontSize: '11px' }}>Qaytishda pustoy</Tag>}
                    </div>
                  )}

                  {/* Buttons Grid */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px',
                    marginTop: '16px',
                    padding: '12px 0',
                    borderTop: '1px solid #f0f0f0'
                  }}>
                    <Button
                      type="primary"
                      icon={<UnorderedListOutlined />}
                      style={{
                        borderRadius: '6px',
                        background: '#1890ff',
                        color: '#fff'
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigateToTripDetails(trip.id);
                      }}
                    >
                      Batafsil
                    </Button>

                    {!isCompleted && (
                      <Button
                        icon={<PlusOutlined />}
                        style={{
                          borderRadius: '6px',
                          borderColor: '#52c41a',
                          color: '#52c41a',
                          background: '#f6ffed'
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAddCargoTrip(trip);
                          setAddCargoModalVisible(true);
                        }}
                      >
                        Yuk qo&apos;shish
                      </Button>
                    )}

                    {!isCompleted && (
                      <Button
                        type="primary"
                        danger
                        icon={<CheckCircleOutlined />}
                        loading={completingTripId === trip.id}
                        style={{ borderRadius: '6px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openCompleteModal(trip);
                        }}
                      >
                        Yakunlash
                      </Button>
                    )}

                    {!isCompleted && onDriverPayment && (
                      <Button
                        icon={<WalletOutlined />}
                        style={{
                          borderRadius: '6px',
                          borderColor: '#1890ff',
                          color: '#1890ff'
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDriverPayment(trip.id);
                        }}
                      >
                        To'lov
                      </Button>
                    )}

                    {!isCompleted && onReturnAdvance && (
                      <Button
                        icon={<ReloadOutlined />}
                        style={{
                          borderRadius: '6px',
                          borderColor: '#faad14',
                          color: '#faad14',
                          background: '#fffbe6'
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onReturnAdvance(trip.id);
                        }}
                      >
                        Qaytarish
                      </Button>
                    )}
                  </div>

                  <div style={{
                    maxHeight: '150px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '4px',
                    background: '#f8f9fa',
                    borderRadius: '6px'
                  }}>
                    {trip.client.map((clientObj: any, cIndex: number) => (
                      <div key={clientObj.id || cIndex} style={{
                        background: '#fff',
                        border: '1px solid #e6f7ff',
                        borderRadius: 6,
                        padding: '6px 10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <ShopOutlined style={{ color: '#1890ff' }} />
                          <Text strong style={{ fontSize: '13px' }}>{clientObj.company}</Text>
                        </div>
                        {clientObj.products && clientObj.products.length > 0 && (
                          <div style={{ fontSize: '11px', color: '#666', marginLeft: '18px' }}>
                            {clientObj.products.map((p: any, pi: number) => (
                              <div key={p.id || pi}>• {p.name} (x{p.count})</div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="price-info">
                  <p><DollarOutlined /> Narxi: <Text strong>{formatCurrency(trip.price)}</Text></p>
                  <p>Haydovchining xarajatlari: {formatCurrency(trip.driver_expense || 0)}</p>
                  <p>Qo'shimcha xarajat: {formatCurrency(trip.dr_price)}</p>
                  <p>Haydovchiga to`lov: {formatCurrency(trip.dp_price)}</p>
                </div>

                <div className="trip-footer">
                  <Text type="secondary">{dayjs(trip.created_at).format('DD.MM.YYYY HH:mm')}</Text>
                  {trip.count && <Badge count={trip.count} color="blue" />}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    );
  };

  // Find the completed trip details for the success modal
  const completedTrip = completedSnapshot?.trip || (completedTripId
    ? displayTrips.find(trip => trip.id === completedTripId) || trips.find(trip => trip.id === completedTripId)
    : null);

  const unresolvedCount = clientStates.filter(
    (c) => c.remainingUzs > 0 && !c.hasConfirmedDebt && !c.deferToDebt
  ).length;


  return (
    <>
      {viewMode === 'table' ? (
        <Table
          columns={tripColumns}
          dataSource={displayTrips}
          rowKey="id"
          loading={loading}
          pagination={pagination ? { pageSize: 10 } : false}
          scroll={{ x: 1200 }}
        />
      ) : (
        <TripCardView />
      )}

      {/* Complete Race Settlement Modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircleOutlined style={{ color: '#1890ff' }} />
            <span>
              Reys #{selectedCompleteTrip?.id} ni yakunlash va hisob-kitob
            </span>
          </div>
        }
        open={completeModalVisible}
        onCancel={() => {
          if (completingTripId !== null) return;
          setCompleteModalVisible(false);
          setSelectedCompleteTrip(null);
        }}
        width={680}
        destroyOnHidden
        footer={[
          <Button
            key="cancel"
            disabled={completingTripId !== null}
            onClick={() => {
              setCompleteModalVisible(false);
              setSelectedCompleteTrip(null);
            }}
          >
            Bekor qilish
          </Button>,
          <Button
            key="submit"
            type="primary"
            danger
            icon={<CheckCircleOutlined />}
            loading={completingTripId !== null}
            disabled={completeModalLoading || unresolvedCount > 0}
            onClick={handleCompleteRace}
          >
            Reysni yakunlash
          </Button>
        ]}
      >
        {selectedCompleteTrip && (
          <div>
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: '12px 16px',
              marginBottom: 14
            }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'space-between' }}>
                <div>
                  <Text type="secondary" style={{ fontSize: 12 }}>Yo&apos;nalish</Text>
                  <div style={{ fontWeight: 600 }}>{selectedCompleteTrip.from1} → {selectedCompleteTrip.to_go}</div>
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 12 }}>Haydovchi</Text>
                  <div style={{ fontWeight: 600 }}>{selectedCompleteTrip.driver?.fullname || '-'}</div>
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 12 }}>Transport</Text>
                  <div style={{ fontWeight: 600 }}>
                    {selectedCompleteTrip.car?.name || '-'}{' '}
                    {selectedCompleteTrip.fourgon ? `/ ${selectedCompleteTrip.fourgon.name}` : ''}
                  </div>
                </div>
              </div>
            </div>

            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="Reys yakunlangandan so'ng u 'Reyslar tarixi' bo'limiga o'tadi va haydovchi, mashina hamda furgon darhol faol (bo'sh) holatga qaytadi."
            />

            {completeModalLoading ? (
              <div style={{ textAlign: 'center', padding: '32px 0' }}>
                <Spin tip="Mijozlar to'lov holati yuklanmoqda..." />
              </div>
            ) : clientStates.length === 0 ? (
              <Alert
                type="success"
                showIcon
                message="Ushbu reysda mijozlar biriktirilmagan (pustoy)"
                description="Reysni yakunlash tugmasini bossangiz, reys tarixga o'tadi va transport vositalari bo'shatiladi."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '420px', overflowY: 'auto', paddingRight: 4 }}>
                {clientStates.map((c) => {
                  const isSettled = c.remainingUzs <= 0;
                  const isUnresolved = c.remainingUzs > 0 && !c.hasConfirmedDebt && !c.deferToDebt;

                  return (
                    <Card
                      key={c.clientId}
                      size="small"
                      style={{
                        borderColor: isUnresolved
                          ? '#ffa39e'
                          : isSettled
                          ? '#b7eb8f'
                          : '#ffd591',
                        background: isUnresolved ? '#fff2f0' : '#fff'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                        <div>
                          <Text strong style={{ fontSize: 15, color: '#1677ff' }}>
                            <ShopOutlined /> {c.displayName}
                          </Text>
                          {c.directorName && (
                            <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                              <UserOutlined /> {c.directorName}
                            </div>
                          )}
                        </div>
                        <div>
                          {isSettled ? (
                            <Tag color="green">To&apos;liq to&apos;langan</Tag>
                          ) : c.hasConfirmedDebt ? (
                            <Tag color="orange">Qarzga rasmiylashtirilgan</Tag>
                          ) : c.deferToDebt ? (
                            <Tag color="volcano">Qarzga o&apos;tkaziladi (Keyinroq beradi)</Tag>
                          ) : c.pendingPaidUzs > 0 ? (
                            <Tag color="gold">Kassada tasdiqlanmagan to&apos;lov mavjud</Tag>
                          ) : (
                            <Tag color="red">To&apos;lanmagan</Tag>
                          )}
                        </div>
                      </div>

                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: 8,
                        background: '#fafafa',
                        padding: '8px 10px',
                        borderRadius: 6,
                        marginBottom: (c.pendingTxs.length > 0 || (c.remainingUzs > 0 && !c.hasConfirmedDebt)) ? 10 : 0
                      }}>
                        <div>
                          <div style={{ fontSize: 11, color: '#8c8c8c' }}>Umumiy summa</div>
                          <div style={{ fontWeight: 600 }}>{formatCurrency(c.expectedUzs, 'UZS')}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 11, color: '#8c8c8c' }}>Tasdiqlangan to&apos;lov</div>
                          <div style={{ fontWeight: 600, color: '#52c41a' }}>{formatCurrency(c.confirmedPaidUzs, 'UZS')}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 11, color: '#8c8c8c' }}>Qolgan summa</div>
                          <div style={{ fontWeight: 700, color: c.remainingUzs > 0 ? '#cf1322' : '#52c41a' }}>
                            {formatCurrency(c.remainingUzs, 'UZS')}
                          </div>
                        </div>
                      </div>

                      {c.pendingTxs.length > 0 && (
                        <div style={{
                          background: '#fffbe6',
                          border: '1px solid #ffe58f',
                          borderRadius: 6,
                          padding: '8px 10px',
                          marginBottom: c.remainingUzs > 0 && !c.hasConfirmedDebt ? 10 : 0
                        }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: '#ad6800', marginBottom: 6 }}>
                            Kassada tasdiqlash kutilayotgan to&apos;lovlar:
                          </div>
                          {c.pendingTxs.map((tx) => (
                            <div
                              key={tx.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '4px 0',
                                gap: 8
                              }}
                            >
                              <span style={{ fontSize: 13 }}>
                                <Tag color="blue">{tx.payment_way_name || 'To\'lov'}</Tag>
                                <strong>{formatCurrency(tx.amount, 'UZS')}</strong>
                                {tx.is_via_driver && (
                                  <Tag color="cyan" style={{ marginLeft: 6 }}>Haydovchi orqali</Tag>
                                )}
                              </span>
                              <Button
                                size="small"
                                type="primary"
                                loading={confirmingTxId === tx.id}
                                onClick={() => handleConfirmPendingInModal(tx.id)}
                              >
                                Tasdiqlash
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}

                      {c.remainingUzs > 0 && !c.hasConfirmedDebt && (
                        <div style={{ borderTop: '1px dashed #e8e8e8', paddingTop: 8 }}>
                          <Checkbox
                            checked={c.deferToDebt}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setClientStates((prev) =>
                                prev.map((row) =>
                                  row.clientId === c.clientId ? { ...row, deferToDebt: checked } : row
                                )
                              );
                            }}
                          >
                            <Text strong>Pulini keyinroq beradi (Qarzga o&apos;tkazish)</Text>
                          </Checkbox>

                          {c.deferToDebt && (
                            <div style={{ marginTop: 8 }}>
                              <Input
                                size="small"
                                placeholder="Izoh (ixtiyoriy, masalan: Mijoz keyinroq to'lashga kelishdi)"
                                value={c.comment}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setClientStates((prev) =>
                                    prev.map((row) =>
                                      row.clientId === c.clientId ? { ...row, comment: val } : row
                                    )
                                  );
                                }}
                              />
                            </div>
                          )}

                          {isUnresolved && (
                            <div style={{ color: '#cf1322', fontSize: 12, marginTop: 6 }}>
                              Yakunlash uchun yuqoridagi kutilayotgan to&apos;lovni tasdiqlang yoki &quot;Pulini keyinroq beradi&quot; bandini belgilang.
                            </div>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}

            {unresolvedCount > 0 && !completeModalLoading && (
              <>
                <Divider style={{ margin: '12px 0' }} />
                <Alert
                  type="warning"
                  showIcon
                  message={`${unresolvedCount} ta mijoz bo'yicha hisob-kitob tugallanmagan`}
                  description="To'lanmagan mijozlar uchun 'Pulini keyinroq beradi (Qarzga o'tkazish)' katakchasini belgilang yoki kutilayotgan to'lovni tasdiqlang."
                />
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Error Modal */}
      <Modal
        title={null}
        open={errorModalVisible}
        onCancel={handleCloseErrorModal}
        footer={null}
        centered
        width={460}
        styles={{
          body: { padding: 0, borderRadius: '12px', overflow: 'hidden' }
        }}
      >
        <div style={{
          padding: '24px',
          textAlign: 'center',
          background: 'linear-gradient(135deg, #fff1f0 0%, #fff 100%)'
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: '#ff4d4f',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: '0 4px 12px rgba(255, 77, 79, 0.3)'
          }}>
            <WarningOutlined style={{ color: '#fff', fontSize: '30px' }} />
          </div>

          <Title level={4} style={{ margin: '0 0 8px', color: '#262626' }}>
            Reysni yakunlab bo&apos;lmadi
          </Title>
          <Text type="secondary">Tizimda to&apos;lov bilan bog&apos;liq to&apos;siq aniqlandi</Text>
        </div>

        <div style={{ padding: '24px' }}>
          {errorMessage && (
            <Alert
              type="error"
              showIcon
              message={errorMessage}
              style={{ marginBottom: 16 }}
            />
          )}

          <div style={{ marginBottom: '24px' }}>
            <Text strong style={{ display: 'block', marginBottom: '8px', color: '#52c41a' }}>
              <CheckCircleOutlined /> Keyingi qadamlar:
            </Text>
            <ul style={{ paddingLeft: '20px', margin: 0, color: '#595959' }}>
              <li>Mijoz to&apos;lovini tekshiring yoki tasdiqlang</li>
              <li>Agar mijoz keyinroq to&apos;lasa, &quot;Pulini keyinroq beradi&quot; katakchasini belgilang</li>
              <li>Barcha mijozlar yopilgandan so&apos;ng qayta urinib ko&apos;ring</li>
            </ul>
          </div>

          <Button
            type="primary"
            block
            size="large"
            onClick={handleCloseErrorModal}
            style={{
              height: '45px',
              borderRadius: '8px',
              background: '#434343',
              borderColor: '#434343',
              boxShadow: '0 4px 10px rgba(0,0,0,0.1)'
            }}
          >
            Tushundim
          </Button>
        </div>
      </Modal>

      {/* Success Modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <CheckOutlined style={{ color: '#52c41a', marginRight: 8 }} />
            <span>Reys muvaffaqiyatli yakunlandi</span>
          </div>
        }
        open={successModalVisible}
        onCancel={handleCloseSuccessModal}
        footer={[
          <Button key="close" type="primary" onClick={handleCloseSuccessModal}>
            Yopish
          </Button>
        ]}
        centered
      >
        <div style={{ padding: '16px 0' }}>
          <Alert
            message="Reys muvaffaqiyatli yakunlandi"
            description={`Reys #${completedTripId} tarixga o'tkazildi. Haydovchi, mashina va furgon faol (bo'sh) holatga qaytarildi.`}
            type="success"
            showIcon
          />

          {completedSnapshot && completedSnapshot.deferredCount > 0 && (
            <Alert
              style={{ marginTop: 12 }}
              type="warning"
              showIcon
              message={`${completedSnapshot.deferredCount} ta mijoz qarzdorlar ro'yxatiga o'tkazildi`}
              description={`Qarzga o'tkazilgan jami summa: ${formatCurrency(completedSnapshot.deferredTotalUzs, 'UZS')}`}
            />
          )}

          {completedTrip && (
            <div style={{ marginTop: 16 }}>
              <Card className="trip-summary-card" variant="borderless">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text strong>Yo`nalish:</Text>
                  <Text>{completedTrip.from1} → {completedTrip.to_go}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text strong>Haydovchi:</Text>
                  <Text>
                    {completedTrip.driver?.fullname || 'Kiritilmagan'}{' '}
                    <Tag color="green" style={{ marginLeft: 4 }}>Bo&apos;sh (Faol)</Tag>
                  </Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text strong>Jami:</Text>
                  <Text type="success">{formatCurrency(completedTrip.price)}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text strong>Haydovchiga to`lov:</Text>
                  <Text>{formatCurrency(completedTrip.dp_price)}</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Text strong>Foyda:</Text>
                  <Text type="success">
                    {formatCurrency(completedTrip.price - completedTrip.dr_price - completedTrip.dp_price)}
                  </Text>
                </div>
              </Card>
            </div>
          )}
        </div>
      </Modal>
      {/* Add Cargo Modal for active trips */}
      <AddCargoModal
        trip={selectedAddCargoTrip}
        open={addCargoModalVisible}
        onClose={() => {
          setAddCargoModalVisible(false);
          setSelectedAddCargoTrip(null);
        }}
        onSuccess={() => {
          queryClient.invalidateQueries();
        }}
      />
    </>
  )
}

export default TripTable