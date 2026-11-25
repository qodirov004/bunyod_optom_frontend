import React, { useMemo } from 'react'
import { Table, Tag, Button, Popconfirm, Space, Avatar, Tooltip } from 'antd'
import {
  EditOutlined,
  DeleteOutlined,
  UserOutlined,
  EyeOutlined,
  ShopOutlined,
} from '@ant-design/icons'
import { Client } from '../../../types/client'

interface ClientsListProps {
  clients: Client[]
  loading: boolean
  total: number
  currentPage: number
  pageSize: number
  onPageChange: (page: number, pageSize: number) => void
  onEdit: (client: Client) => void
  onView: (client: Client) => void
  onDelete: (id: number) => void
}

export const ClientsList: React.FC<ClientsListProps> = ({
  clients,
  loading,
  total,
  currentPage,
  pageSize,
  onPageChange,
  onEdit,
  onView,
  onDelete,
}) => {
  const columns = useMemo(
    () => [
      {
        title: '№',
        key: 'index',
        width: 60,
        render: (_: any, __: any, index: number) => (currentPage - 1) * pageSize + index + 1,
      },
      {
        title: 'Kompaniya / Mijoz',
        key: 'companyClient',
        render: (record: Client) => {
          const companyName = record.company?.trim();
          const fullName = `${record.first_name || ''} ${record.last_name || ''}`.trim();
          const primary = companyName || fullName || '-';
          const sub = companyName && fullName && companyName.toLowerCase() !== fullName.toLowerCase() ? fullName : '';
          return (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Avatar 
                icon={companyName ? <ShopOutlined /> : <UserOutlined />} 
                style={{ marginRight: 8, backgroundColor: companyName ? '#1890ff' : undefined, flexShrink: 0 }} 
              />
              <div>
                <div style={{ fontWeight: 600 }}>{primary}</div>
                {sub && <div style={{ fontSize: '12px', color: '#8c8c8c' }}>{sub}</div>}
              </div>
            </div>
          );
        },
      },
      {
        title: "Mas'ul shaxs",
        key: 'responsiblePerson',
        render: (record: Client) => `${record.first_name || ''} ${record.last_name || ''}`.trim() || '-',
      },
      {
        title: 'Telefon',
        dataIndex: 'number',
        key: 'number',
        render: (number: string) => number || '-',
      },
      {
        title: 'Shahar',
        dataIndex: 'city',
        key: 'city',
        render: (city: string) => city || '-',
      },
      {
        title: 'Haydovchi',
        key: 'driver',
        render: (record: Client) => (
          <Tag color={record.driver ? 'blue' : 'default'}>
            {record.driver ? 'Ha' : "Yo'q"}
          </Tag>
        ),
      },
      {
        title: 'Status',
        key: 'status',
        render: () => {
          const colorMap: Record<string, string> = {
            active: 'green',
            inactive: 'orange',
            blocked: 'red',
          }
          const textMap: Record<string, string> = {
            active: 'Faol',
            inactive: 'Faol emas',
            blocked: 'Bloklangan',
          }
          
          const status = 'active';

          return (
            <Tag color={colorMap[status] || 'default'}>
              {textMap[status] || status}
            </Tag>
          )
        },
      },
      {
        title: 'Amallar',
        key: 'actions',
        render: (record: Client) => (
          <Space>
            <Tooltip title="Batafsil ko'rish">
              <Button
                type="primary"
                icon={<EyeOutlined />}
                onClick={() => onView(record)}
                ghost
              />
            </Tooltip>
            <Tooltip title="O'zgartirish">
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => onEdit(record)}
              />
            </Tooltip>
            <Popconfirm
              title="Mijozni o'chirishni xohlaysizmi?"
              onConfirm={() => record.id && onDelete(record.id)}
              okText="Ha"
              cancelText="Yo'q"
            >
              <Tooltip title="O'chirish">
                <Button danger icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [onEdit, onDelete, onView],
  )

  return (
    <Table
      columns={columns}
      dataSource={clients}
      rowKey="id"
      loading={loading}
      scroll={{ x: 'max-content' }}
      pagination={{
        current: currentPage,
        pageSize: pageSize,
        total: total,
        onChange: onPageChange,
        showSizeChanger: true,
        pageSizeOptions: ['10', '20', '50', '100'],
        showTotal: (total) => `Jami ${total} ta`,
      }}
    />
  )
}
