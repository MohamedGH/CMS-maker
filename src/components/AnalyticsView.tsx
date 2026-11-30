import { useMemo, useState } from 'react';
import { Download, Lock, TrendingUp } from 'lucide-react';
import { Product, SaleRecord, SalesChannel } from '../types';
import { formatCurrency } from '../data/seedData';

interface AnalyticsViewProps {
  salesRecords: SaleRecord[];
  products: Product[];
  moduleEnabled: boolean;
  onEnableModule: () => Promise<void>;
}

const CHANNEL_LABELS: Record<SalesChannel, string> = {
  online: 'Commande en ligne',
  click_collect: 'Click & Collect',
  in_store: 'Vente boutique',
};

export function AnalyticsView({
  salesRecords,
  products,
  moduleEnabled,
  onEnableModule,
}: AnalyticsViewProps) {
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'revenue' | 'margin' | 'units'>('revenue');

  const cutoffDateKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - (periodDays - 1));
    return d.toISOString().slice(0, 10);
  }, [periodDays]);

  const filteredSales = useMemo(
    () => salesRecords.filter((r) => r.dateKey >= cutoffDateKey),
    [salesRecords, cutoffDateKey],
  );

  const summary = useMemo(() => {
    const revenue = filteredSales.reduce((s, r) => s + r.revenue, 0);
    const margin = filteredSales.reduce((s, r) => s + r.margin, 0);
    const units = filteredSales.reduce((s, r) => s + r.quantity, 0);
    const distinctOrders = new Set(filteredSales.map((r) => r.orderId)).size;
    const avgBasket = distinctOrders > 0 ? revenue / distinctOrders : 0;
    const marginPct = revenue > 0 ? (margin / revenue) * 100 : 0;
    return { revenue, margin, units, distinctOrders, avgBasket, marginPct };
  }, [filteredSales]);

  const dailySeries = useMemo(() => {
    const days: { dateKey: string; label: string; revenue: number; margin: number; units: number }[] = [];
    for (let i = periodDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
      const rows = filteredSales.filter((r) => r.dateKey === dateKey);
      days.push({
        dateKey,
        label,
        revenue: rows.reduce((s, r) => s + r.revenue, 0),
        margin: rows.reduce((s, r) => s + r.margin, 0),
        units: rows.reduce((s, r) => s + r.quantity, 0),
      });
    }
    return days;
  }, [filteredSales, periodDays]);

  const maxDailyRevenue = useMemo(
    () => Math.max(100, ...dailySeries.map((d) => d.revenue)),
    [dailySeries],
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { category: string; revenue: number; margin: number; units: number }
    >();
    for (const r of filteredSales) {
      const cur = map.get(r.category) || {
        category: r.category,
        revenue: 0,
        margin: 0,
        units: 0,
      };
      cur.revenue += r.revenue;
      cur.margin += r.margin;
      cur.units += r.quantity;
      map.set(r.category, cur);
    }
    const list = Array.from(map.values());
    list.sort((a, b) => b[sortBy] - a[sortBy]);
    return list;
  }, [filteredSales, sortBy]);

  const channelBreakdown = useMemo(() => {
    const channels: SalesChannel[] = ['online', 'click_collect', 'in_store'];
    return channels.map((ch) => {
      const rows = filteredSales.filter((r) => r.channel === ch);
      const revenue = rows.reduce((s, r) => s + r.revenue, 0);
      const units = rows.reduce((s, r) => s + r.quantity, 0);
      const share = summary.revenue > 0 ? (revenue / summary.revenue) * 100 : 0;
      return { channel: ch, label: CHANNEL_LABELS[ch], revenue, units, share };
    });
  }, [filteredSales, summary.revenue]);

  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { productId: string; productName: string; category: string; revenue: number; margin: number; units: number }
    >();
    for (const r of filteredSales) {
      const cur = map.get(r.productId) || {
        productId: r.productId,
        productName: r.productName,
        category: r.category,
        revenue: 0,
        margin: 0,
        units: 0,
      };
      cur.revenue += r.revenue;
      cur.margin += r.margin;
      cur.units += r.quantity;
      map.set(r.productId, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredSales]);

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Commande',
      'Article',
      'Catégorie',
      'Canal',
      'Quantité',
      'Prix Unitaire',
      'CA (€)',
      'Marge (€)',
    ];
    const rows = filteredSales.map((r) => [
      r.dateKey,
      r.orderId,
      `"${r.productName.replace(/"/g, '""')}"`,
      `"${r.category.replace(/"/g, '""')}"`,
      CHANNEL_LABELS[r.channel] || r.channel,
      String(r.quantity),
      r.unitPrice.toFixed(2),
      r.revenue.toFixed(2),
      r.margin.toFixed(2),
    ]);
    const csv = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `analytics-ventes-${periodDays}j.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!moduleEnabled) {
    return (
      <div className="bg-white border border-[#E6E4DE] rounded-xl p-10 text-center max-w-xl mx-auto space-y-4">
        <Lock className="w-8 h-8 text-[#71717A] mx-auto stroke-[1.5]" />
        <h2 className="text-lg font-semibold text-[#18181B]">
          Module « Analytics détaillées & Export CSV » désactivé
        </h2>
        <p className="text-sm text-[#52525B] leading-relaxed">
          Activez ce module pour analyser vos marges nettes, comparer les canaux de
          vente, suivre la rotation par catégorie et exporter vos rapports comptables.
        </p>
        <button
          type="button"
          onClick={() => void onEnableModule()}
          className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors cursor-pointer"
        >
          Activer le module Analytics
        </button>
      </div>
    );
  }

  const activeHoverDay =
    dailySeries.find((d) => d.dateKey === hoveredDay) ||
    dailySeries[dailySeries.length - 1];

  const stockValuation = products.reduce(
    (sum, p) => sum + p.stock * p.costPrice,
    0,
  );

  return (
    <div className="space-y-6 min-w-0">
      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="flex items-center gap-1 p-1 bg-[#EAE8E1] rounded-lg w-full sm:w-fit max-w-full overflow-x-auto">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setPeriodDays(days)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                periodDays === days
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {days} derniers jours
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredSales.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-[#E6E4DE] text-[#18181B] rounded-lg hover:bg-[#F1F0EC] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer w-fit shrink-0"
        >
          <Download className="w-4 h-4" />
          Exporter CSV ({filteredSales.length} lignes)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#71717A]">Chiffre d’affaires ({periodDays}j)</p>
          <p className="text-2xl font-mono font-semibold text-[#18181B] tabular-nums">
            {formatCurrency(summary.revenue)}
          </p>
          <p className="text-xs text-[#52525B] tabular-nums">
            {summary.units} unité{summary.units > 1 ? 's' : ''} vendue
            {summary.units > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#71717A]">Marge brute réalisée</p>
          <p className="text-2xl font-mono font-semibold text-[#16A34A] tabular-nums">
            {formatCurrency(summary.margin)}
          </p>
          <p className="text-xs text-[#52525B] tabular-nums">
            Taux de marge : {summary.marginPct.toFixed(1)}%
          </p>
        </div>

        <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#71717A]">Panier moyen</p>
          <p className="text-2xl font-mono font-semibold text-[#18181B] tabular-nums">
            {formatCurrency(summary.avgBasket)}
          </p>
          <p className="text-xs text-[#52525B] tabular-nums">
            Sur {summary.distinctOrders} transaction
            {summary.distinctOrders > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#71717A]">Valorisation stock (coût)</p>
          <p className="text-2xl font-mono font-semibold text-[#18181B] tabular-nums">
            {formatCurrency(stockValuation)}
          </p>
          <p className="text-xs text-[#52525B] tabular-nums">
            {products.reduce((s, p) => s + p.stock, 0)} pièces en réserve
          </p>
        </div>
      </div>

      {/* Daily Revenue & Margin Chart */}
      <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#18181B]">
              Évolution quotidienne du chiffre d’affaires & marge
            </h3>
            <p className="text-xs text-[#71717A]">
              Survolez une journée pour inspecter le détail exact
            </p>
          </div>
          {activeHoverDay && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg px-3 py-1.5 max-w-full">
              <span className="text-[#52525B]">{activeHoverDay.label}</span>
              <span className="font-semibold text-[#18181B]">
                CA {formatCurrency(activeHoverDay.revenue)}
              </span>
              <span className="text-[#16A34A]">
                Marge {formatCurrency(activeHoverDay.margin)}
              </span>
              <span className="text-[#71717A]">{activeHoverDay.units} u.</span>
            </div>
          )}
        </div>

        <div className="h-56 flex items-end gap-0.5 sm:gap-1.5 pt-4 border-b border-[#E6E4DE] min-w-0">
          {dailySeries.map((day) => {
            const revHeightPct = Math.max(
              day.revenue > 0 ? 6 : 2,
              Math.round((day.revenue / maxDailyRevenue) * 100),
            );
            const marginHeightPct =
              day.revenue > 0
                ? Math.max(4, Math.round((day.margin / maxDailyRevenue) * 100))
                : 0;
            const isSelected = hoveredDay === day.dateKey;
            return (
              <div
                key={day.dateKey}
                onMouseEnter={() => setHoveredDay(day.dateKey)}
                onMouseLeave={() => setHoveredDay(null)}
                className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 group cursor-pointer"
              >
                <div className="w-full flex items-end justify-center gap-0.5 h-full">
                  <div
                    style={{ height: `${revHeightPct}%` }}
                    className={`w-full max-w-[18px] rounded-t transition-colors ${
                      day.revenue === 0
                        ? 'bg-[#EAE8E1]'
                        : isSelected
                          ? 'bg-[#1B4332]'
                          : 'bg-[#1B4332]/80'
                    }`}
                  />
                  {marginHeightPct > 0 && (
                    <div
                      style={{ height: `${marginHeightPct}%` }}
                      className="w-full max-w-[8px] rounded-t bg-[#9A6B2F]/75"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#71717A] tabular-nums">
          <span>{dailySeries[0]?.label}</span>
          <div className="flex flex-wrap items-center gap-4 font-sans">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#1B4332] rounded-xs inline-block" />
              Chiffre d’affaires
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#9A6B2F]/75 rounded-xs inline-block" />
              Marge brute
            </span>
          </div>
          <span>{dailySeries[dailySeries.length - 1]?.label}</span>
        </div>
      </div>

      {/* Category & Channel Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#18181B]">
              Performance par catégorie
            </h3>
            <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg">
              {(
                [
                  { id: 'revenue', label: 'CA' },
                  { id: 'margin', label: 'Marge' },
                  { id: 'units', label: 'Volume' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSortBy(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                    sortBy === tab.id
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-[#71717A] py-8 text-center">
              Aucune vente enregistrée sur cette période.
            </p>
          ) : (
            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full min-w-[440px] text-sm">
                <thead>
                  <tr className="border-b border-[#E6E4DE] text-xs text-[#71717A] text-left">
                    <th className="py-2.5 font-medium">Catégorie</th>
                    <th className="py-2.5 font-medium text-right">Unités</th>
                    <th className="py-2.5 font-medium text-right">CA</th>
                    <th className="py-2.5 font-medium text-right">Marge</th>
                    <th className="py-2.5 font-medium text-right">Part CA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DE]">
                  {categoryBreakdown.map((cat) => {
                    const share =
                      summary.revenue > 0
                        ? (cat.revenue / summary.revenue) * 100
                        : 0;
                    return (
                      <tr key={cat.category} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 font-medium text-[#18181B]">
                          {cat.category}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-[#52525B]">
                          {cat.units}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums font-medium text-[#18181B]">
                          {formatCurrency(cat.revenue)}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-[#16A34A]">
                          {formatCurrency(cat.margin)}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-[#52525B]">
                          {share.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#18181B]">
              Répartition par canal de vente
            </h3>
            <TrendingUp className="w-4 h-4 text-[#71717A]" />
          </div>

          <div className="space-y-4">
            {channelBreakdown.map((ch) => (
              <div key={ch.channel} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#18181B]">{ch.label}</span>
                  <span className="font-mono tabular-nums text-[#52525B]">
                    {formatCurrency(ch.revenue)} · {ch.share.toFixed(0)}%
                  </span>
                </div>
                <div className="h-2 bg-[#F1F0EC] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1B4332] rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.round(ch.share))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#E6E4DE] space-y-2.5">
            <h4 className="text-xs font-semibold text-[#18181B]">
              Meilleures ventes de la période
            </h4>
            {topProducts.length === 0 ? (
              <p className="text-xs text-[#71717A]">Pas encore de classement.</p>
            ) : (
              <div className="space-y-2">
                {topProducts.map((item, idx) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <span className="truncate text-[#18181B]">
                      <span className="font-mono text-[#71717A] mr-2">
                        0{idx + 1}.
                      </span>
                      {item.productName}
                    </span>
                    <span className="font-mono tabular-nums text-[#18181B] shrink-0">
                      {formatCurrency(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
