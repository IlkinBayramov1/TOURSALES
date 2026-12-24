import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Calendar, Sparkles, MapPin } from 'lucide-react';
import {
  Button,
  Input,
  ConfirmModal,
  TourRouteMap,
  TourRouteMapPoint,
} from '@toursales/ui';
import {
  ItineraryItem,
  AZ_REGION_GROUPS,
  AzRegionMeta,
  findAzRegion,
} from '@toursales/types';
import './ItineraryBuilder.css';

interface ItineraryBuilderProps {
  items: ItineraryItem[];
  onChange: (items: ItineraryItem[]) => void;
  selectedRegions?: string[];
  mapPoints?: TourRouteMapPoint[];
  fallbackAddress?: string;
  onGenerateFromRegions?: () => void;
}

export const ItineraryBuilder: React.FC<ItineraryBuilderProps> = ({
  items,
  onChange,
  selectedRegions,
  mapPoints,
  fallbackAddress,
  onGenerateFromRegions,
}) => {
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);

  const prioritizedRegions = useMemo<AzRegionMeta[]>(() => {
    if (!Array.isArray(selectedRegions) || selectedRegions.length === 0) return [];
    const seen = new Set<string>();
    const list: AzRegionMeta[] = [];
    for (const raw of selectedRegions) {
      const meta = findAzRegion(raw);
      if (!meta) continue;
      const key = meta.code.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(meta);
    }
    return list;
  }, [selectedRegions]);

  const prioritizedCodeSet = useMemo(
    () => new Set(prioritizedRegions.map((r) => r.code.toLowerCase())),
    [prioritizedRegions]
  );

  const handleAddItem = () => {
    const newItem: ItineraryItem = {
      id: Math.random().toString(36).substring(2, 9),
      day: items.length > 0 ? items[items.length - 1].day : 1,
      time: '08:00',
      title: '',
      description: '',
    };
    onChange([...items, newItem]);
  };

  const handleRemoveItem = (index: number) => {
    const updated = items.filter((_, idx) => idx !== index);
    onChange(updated);
  };

  const handleUpdateItem = (index: number, field: keyof ItineraryItem, value: any) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  const handleStopRegionChange = (index: number, regionValue: string) => {
    const updated = [...items];
    const current = updated[index];
    if (!regionValue) {
      updated[index] = {
        ...current,
        regionCode: undefined,
        regionName: undefined,
        lat: undefined,
        lng: undefined,
      };
      onChange(updated);
      return;
    }

    const meta = findAzRegion(regionValue);
    if (meta) {
      updated[index] = {
        ...current,
        regionCode: meta.code,
        regionName: meta.nameAz,
        lat: meta.lat,
        lng: meta.lng,
      };
    } else {
      updated[index] = {
        ...current,
        regionCode: regionValue,
        regionName: regionValue,
      };
    }
    onChange(updated);
  };

  const handleGenerateClick = () => {
    if (!onGenerateFromRegions) return;
    if (items.length > 0) {
      setConfirmRegenerateOpen(true);
      return;
    }
    onGenerateFromRegions();
  };

  return (
    <div className="vendor-itinerary-builder">
      <div className="vendor-itinerary-header">
        <div>
          <h4>Tur Proqramı və Qrafik</h4>
          <p>Səyahətçilər üçün günbəgün və saatbasaat planlanan tədbirləri əlavə edin.</p>
        </div>
        <div className="vendor-itinerary-header-actions">
          {onGenerateFromRegions && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGenerateClick}
            >
              <Sparkles size={15} />
              <span>
                {items.length > 0
                  ? 'Regionlara görə marşrutu yenilə'
                  : 'Regionlara görə marşrutu yarat'}
              </span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddItem}
          >
            <Plus size={16} />
            <span>Fəaliyyət Əlavə Et</span>
          </Button>
        </div>
      </div>

      {mapPoints && mapPoints.length > 0 && (
        <div className="vendor-itinerary-map-wrap">
          <TourRouteMap
            points={mapPoints}
            fallbackAddress={fallbackAddress}
            title="Marşrut və Dayanacaqlar Xəritəsi"
            height={240}
          />
        </div>
      )}

      {items.length === 0 ? (
        <div className="vendor-itinerary-empty">
          <Calendar size={32} />
          <p>Hələ ki heç bir proqram bəndi əlavə olunmayıb.</p>
          <div className="vendor-itinerary-empty-actions">
            {onGenerateFromRegions && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleGenerateClick}
              >
                <Sparkles size={15} />
                <span>Regionlara görə avtomatik yarat</span>
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={handleAddItem}>
              İlk Qrafiki Əlavə Et
            </Button>
          </div>
        </div>
      ) : (
        <div className="vendor-itinerary-list">
          {items.map((item, index) => {
            const resolvedRegionCode =
              item.regionCode ||
              (item.regionName ? findAzRegion(item.regionName)?.code || '' : '');

            return (
              <div key={item.id ?? index} className="vendor-itinerary-row">
                <div className="vendor-itinerary-top-grid">
                  <div className="vendor-itinerary-col day-col">
                    <Input
                      label="Gün"
                      type="number"
                      min={1}
                      value={item.day.toString()}
                      onChange={(e) =>
                        handleUpdateItem(index, 'day', parseInt(e.target.value, 10) || 1)
                      }
                    />
                  </div>

                  <div className="vendor-itinerary-col time-col">
                    <Input
                      label="Saat"
                      type="text"
                      placeholder="08:00"
                      value={item.time}
                      onChange={(e) => handleUpdateItem(index, 'time', e.target.value)}
                    />
                  </div>

                  <div className="vendor-itinerary-col region-col">
                    <label className="vendor-itinerary-select-label">
                      <MapPin size={12} />
                      <span>Region (isteğe bağlı)</span>
                    </label>
                    <select
                      className="vendor-itinerary-region-select"
                      value={resolvedRegionCode}
                      onChange={(e) => handleStopRegionChange(index, e.target.value)}
                    >
                      <option value="">— Seçilməyib —</option>
                      {prioritizedRegions.length > 0 && (
                        <optgroup label="Seçilmiş marşrut regionları">
                          {prioritizedRegions.map((reg) => (
                            <option key={`sel-${reg.code}`} value={reg.code}>
                              {reg.nameAz}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {AZ_REGION_GROUPS.map((group) => {
                        const opts =
                          prioritizedRegions.length > 0
                            ? group.options.filter(
                                (o) => !prioritizedCodeSet.has(o.code.toLowerCase())
                              )
                            : group.options;
                        if (opts.length === 0) return null;
                        return (
                          <optgroup key={group.group} label={group.group}>
                            {opts.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.nameAz}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>
                  </div>

                  <div className="vendor-itinerary-col title-col">
                    <Input
                      label="Tədbir / Məkan Başlığı"
                      placeholder="Məs: Cıdır düzündə çay süfrəsi"
                      value={item.title}
                      onChange={(e) => handleUpdateItem(index, 'title', e.target.value)}
                    />
                  </div>

                  <div className="vendor-itinerary-col action-col">
                    <button
                      type="button"
                      className="vendor-itinerary-remove-btn"
                      onClick={() => handleRemoveItem(index)}
                      title="Sil"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="vendor-itinerary-bottom-grid">
                  <div className="vendor-itinerary-col desc-col">
                    <Input
                      label="Təsvir (isteğe bağlı)"
                      placeholder="Məlumat və bələdçi tövsiyələri"
                      value={item.description}
                      onChange={(e) =>
                        handleUpdateItem(index, 'description', e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmRegenerateOpen}
        title="Marşrut Qrafikini Yenilə"
        message="Mövcud proqram bəndləri seçilmiş regionlara və tur tarixlərinə uyğun yenidən yaradılacaq. Davam etmək istəyirsiniz?"
        confirmText="Bəli, yenilə"
        cancelText="İmtina et"
        variant="warning"
        onConfirm={() => {
          setConfirmRegenerateOpen(false);
          onGenerateFromRegions?.();
        }}
        onCancel={() => setConfirmRegenerateOpen(false)}
      />
    </div>
  );
};
