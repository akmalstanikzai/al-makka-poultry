import React from 'react';
import { ArrowUpRight, Wheat } from 'lucide-react';

export const StockAlertList = ({ materials, threshold, t, getLocalizedName, onRestock }) => <div className="stock-alert-list">
    {materials.map(item => {
        const limit = Number(item.lowStockThreshold ?? threshold);
        const stock = Number(item.stockKg || 0);
        const percent = limit > 0 ? Math.max(0, Math.min(100, stock / limit * 100)) : 0;
        return <article className="stock-alert-item" key={item.id}>
            <div className="stock-alert-item-heading"><span className="stock-alert-wheat"><Wheat size={19} aria-hidden="true"/></span><h4>{getLocalizedName(item.name)}</h4><span className="stock-alert-status">{t.statusLow}</span></div>
            <dl className="stock-alert-quantities">
                <div><dt>{t.currentStockLabel}</dt><dd><bdi dir="ltr">{stock.toLocaleString('en-US', { maximumFractionDigits: 3 })}</bdi> <small>{t.kilo}</small></dd></div>
                <div><dt>{t.thresholdLimitLabel}</dt><dd><bdi dir="ltr">{limit.toLocaleString('en-US', { maximumFractionDigits: 3 })}</bdi> <small>{t.kilo}</small></dd></div>
            </dl>
            <div className="stock-alert-progress" aria-hidden="true"><span style={{ width: `${percent}%` }}/></div>
            <button type="button" onClick={() => onRestock(item)}><span>{t.restockNow}</span><ArrowUpRight size={15} aria-hidden="true"/></button>
        </article>;
    })}
</div>;
