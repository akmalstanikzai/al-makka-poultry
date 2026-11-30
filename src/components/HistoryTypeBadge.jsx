import React from 'react';
import { Banknote, Boxes, HandCoins, History, PackagePlus, ShoppingCart, Truck, Wheat } from 'lucide-react';

const transactionIcons = {
    purchase: PackagePlus,
    sale: ShoppingCart,
    payment: Banknote,
    goods_settlement: Boxes,
    raw_goods_settlement: Wheat,
    cash_given: HandCoins,
    transport_fee: Truck,
};

export const HistoryTypeBadge = ({ type, label }) => {
    const Icon = transactionIcons[type] || History;
    return <span className="history-type-badge"><Icon size={13} aria-hidden="true"/>{label}</span>;
};
