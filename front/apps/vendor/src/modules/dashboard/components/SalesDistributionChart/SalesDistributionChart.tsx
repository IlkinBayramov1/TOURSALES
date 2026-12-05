import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import './SalesDistributionChart.css';

interface PieEntry {
  name: string;
  value: number;
  tickets?: number;
  color: string;
}

interface SalesDistributionChartProps {
  data?: PieEntry[];
  totalTickets?: number;
}

export const SalesDistributionChart: React.FC<SalesDistributionChartProps> = ({
  data = [],
  totalTickets = 0,
}) => {
  const hasData = Boolean(data && data.length > 0 && data.some((d) => d.value > 0));

  return (
    <div className="vendor-pie-chart-card">
      <div className="vendor-chart-card-header">
        <h3 className="vendor-chart-card-title">Satışların Bölgüsü</h3>
      </div>

      {!hasData ? (
        <div className="vendor-pie-empty-state">
          <PieChartIcon size={28} strokeWidth={1.75} />
          <p>Bu dövr üzrə satış bölgüsü məlumatı yoxdur.</p>
        </div>
      ) : (
        <div className="vendor-pie-container-wrap">
          <div className="vendor-pie-render-box">
            <ResponsiveContainer width="100%" height={170}>
              <PieChart>
                <Pie
                  data={data}
                  innerRadius={55}
                  outerRadius={75}
                  paddingAngle={5}
                  dataKey="value"
                  stroke="none"
                >
                  {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <RechartsTooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: 'none',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.1)',
                    fontSize: '13px',
                  }}
                  formatter={(value: any, name: any) => [`${value}%`, name]}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="vendor-pie-center-text">
              <strong>{totalTickets > 999 ? `${(totalTickets / 1000).toFixed(1)}K` : totalTickets}</strong>
              <span>Bilet</span>
            </div>
          </div>

          <div className="vendor-pie-legend">
            {data.map((item, i) => (
              <div key={i} className="vendor-legend-item">
                <div className="vendor-legend-dot" style={{ backgroundColor: item.color }} />
                <span className="vendor-legend-text">{item.name}</span>
                <span className="vendor-legend-value">
                  {item.value}% {item.tickets !== undefined ? `(${item.tickets} əd)` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
