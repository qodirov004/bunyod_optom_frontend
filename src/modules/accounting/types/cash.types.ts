export interface Cash {
    id: number;
    client: number;
    client_name: string;
    client_company?: string | null;
    rays: number | null;
    rays_id?: number | null;
    rays_history?: number | null;
    rays_display_id?: number | null;
    product?: number;
    product_name?: string;
    driver: number;
    driver_name: string;
    amount: number;
    currency: number | string;
    status: CashStatus;
    payment_way: number;
    payment_way_name: string;
    is_confirmed_by_cashier: boolean;
    cashier?: number;
    cashier_name?: string;
    comment?: string;
    is_debt: boolean;
    is_via_driver: boolean;
    is_delivered_to_cashier: boolean;
    total_expected_amount: number;
    paid_amount: number;
    remaining_debt: number;
    custom_rate_to_uzs?: number | string;
    created_at: string;
    updated_at: string;
}

export interface CashCreate {
    id?: number;
    client: number;
    client_name?: string;
    client_company?: string | null;
    rays?: number | null;
    rays_history?: number | null;
    rays_display_id?: number | null;
    product?: number;
    driver?: number;
    amount: number;
    currency: number | string;
    payment_way: number;
    comment?: string;
    is_debt?: boolean;
    is_via_driver?: boolean;
    is_delivered_to_cashier?: boolean;
    total_expected_amount: number;
    paid_amount: number;
    date: string;
    move_type: string;
    payment_type?: string;
    employee?: number;
    custom_rate_to_uzs?: number | string;
    created_at?: string;
}

export interface ClientDebt {
    client__id: number;
    client__first_name: string;
    total_debt: number;
}

export interface ClientDebtDetail {
    client_id: number;
    first_name: string;
    expected_usd: number;
    paid: {
        USD: number;
    };
    total_usd: number;
    remaining_debt_usd: number;
}

export interface CashOverview {
    cashbox: {
        USD: number;
        RUB: number;
        EUR: number;
        UZS: number;
        KZT: number;
        total_in_usd: number;
        total_in_uzs?: number;
        client_income_uzs?: number;
        naqd_uzs?: number;
        bank_uzs?: number;
        driver_returned_uzs?: number;
    };
    expenses: {
        dp_price_usd: number;
        dp_price_uzs?: number;
        salaries_usd: number;
        salaries_uzs?: number;
        driver_expenses_uzs?: number;
        total_expenses_usd: number;
        total_expenses_uzs?: number;
    };
    final_balance_usd: number;
    final_balance_uzs?: number;
}

export interface RaysClient {
    id: number;
    first_name: string;
    company?: string;
    total_expected_amount_uzs?: number;
    total_expected_amount_usd?: number;
    casa_paid?: number;
    casa_paid_uzs?: number;
    total_remaining_uzs?: number;
    total_remaining_usd?: number;
    pending_paid_uzs?: number;
    pending_count?: number;
    pending_tx_ids?: number[];
    has_pending?: boolean;
    has_confirmed_debt?: boolean;
    products?: { id: number; name: string; price_uzs?: number; price_usd?: number }[];
}

export interface RaysClientsMap {
    rays_id: number;
    clients: RaysClient[];
}

export interface CashCategory {
    id: number;
    name: string;
}

export interface CashHistory {
    currency_name: string;
    id: number;
    amount: number;
    currency: string;
    status: CashStatus;
    custom_rate_to_uzs: number;
    comment: string;
    is_via_driver: boolean;
    is_confirmed_by_cashier: boolean;
    is_delivered_to_cashier: boolean;
    total_expected_amount: number;
    paid_amount: number;
    remaining_debt: number;
    is_debt: boolean;
    created_at: string;
    moved_at: string;
    client: number;
    client_name?: string;
    client_company?: string | null;
    rays: number | null;
    rays_history: number | null;
    rays_display_id?: number | null;
    product: number;
    driver: number;
    driver_name?: string;
    payment_way?: any;
    payment_name?: string;
    payment_way_name?: string;
    cashier: number;
}

export interface Currency {
    id: number;
    currency: string;
    rate_to_uzs: string;
    updated_at: string;
}

export type CashStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

export interface CashFilter {
    status?: CashStatus;
    client?: number;
    driver?: number;
    rays?: number;
    rays_history?: number;
    payment_way?: number;
    is_debt?: boolean;
    is_via_driver?: boolean;
    is_confirmed_by_cashier?: boolean;
    is_delivered_to_cashier?: boolean;
    date_from?: string;
    date_to?: string;
}

export interface CashSummary {
    total_amount: number;
    completed_count: number;
    pending_count: number;
    cancelled_count: number;
    total_count: number;
}

export interface ServiceTotals {
    all_expenses: ServiceRecord[];
    totals_usd: {
        texnic: number;
        balon: number;
        balon_furgon: number;
        chiqimlik: number;
        optol: number;
        total: number;
    };
}

export interface ServiceRecord {
    id?: number;
    type: string;
    price: number;
    currency: string;
    usd_value: number;
    car: number;
    car_name: string;
    kilometer: number;
    created_at: string;
} 