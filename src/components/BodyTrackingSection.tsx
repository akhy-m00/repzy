import React, { useMemo, useState } from 'react';
import {
  Camera,
  Lock,
  Plus,
  Ruler,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  MensurationRecord,
  PhotoProgressionRecord,
} from '../services/storageService';

interface BodyTrackingSectionProps {
  measurements: MensurationRecord[];
  photos: PhotoProgressionRecord[];
  currentWeightKg: number;
  onAddMeasurement: (entry: Omit<MensurationRecord, 'id'>) => Promise<void>;
  onDeleteMeasurement: (id: number) => Promise<void>;
  onAddPhoto: (entry: Omit<PhotoProgressionRecord, 'id'>) => Promise<void>;
  onDeletePhoto: (id: number) => Promise<void>;
}

const MEASUREMENT_FIELDS: Array<{
  key: keyof Pick<
    MensurationRecord,
    'poitrineCm' | 'tailleCm' | 'brasCm' | 'cuisseCm' | 'epaulesCm'
  >;
  label: string;
}> = [
  { key: 'poitrineCm', label: 'Poitrine' },
  { key: 'tailleCm', label: 'Taille' },
  { key: 'brasCm', label: 'Bras' },
  { key: 'cuisseCm', label: 'Cuisse' },
  { key: 'epaulesCm', label: 'Épaules' },
];

/**
 * Compresse une photo localement via HTML5 `<canvas>` (max 1080px, WebP ou JPEG)
 * pour préserver la mémoire du téléphone dans IndexedDB.
 */
async function compressImageToDataUrl(
  file: File,
  maxDimension = 1080
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible');
    ctx.drawImage(img, 0, 0, width, height);

    const webp = canvas.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const BodyTrackingSection: React.FC<BodyTrackingSectionProps> = ({
  measurements,
  photos,
  currentWeightKg,
  onAddMeasurement,
  onDeleteMeasurement,
  onAddPhoto,
  onDeletePhoto,
}) => {
  const todayISO = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Formulaire mensurations
  const [mDate, setMDate] = useState(todayISO);
  const [poitrine, setPoitrine] = useState('');
  const [taille, setTaille] = useState('');
  const [bras, setBras] = useState('');
  const [cuisse, setCuisse] = useState('');
  const [epaules, setEpaules] = useState('');

  // Formulaire photo & comparateur Avant / Après
  const [photoDate, setPhotoDate] = useState(todayISO);
  const [photoNote, setPhotoNote] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const sortedPhotos = useMemo(
    () => [...photos].sort((a, b) => a.dateISO.localeCompare(b.dateISO)),
    [photos]
  );

  const [beforePhotoId, setBeforePhotoId] = useState<number | null>(null);
  const [afterPhotoId, setAfterPhotoId] = useState<number | null>(null);
  const [sliderPct, setSliderPct] = useState<number>(50);

  const resolvedBefore = useMemo(() => {
    if (sortedPhotos.length === 0) return null;
    return (
      sortedPhotos.find((p) => p.id === beforePhotoId) ?? sortedPhotos[0]
    );
  }, [sortedPhotos, beforePhotoId]);

  const resolvedAfter = useMemo(() => {
    if (sortedPhotos.length === 0) return null;
    return (
      sortedPhotos.find((p) => p.id === afterPhotoId) ??
      sortedPhotos[sortedPhotos.length - 1]
    );
  }, [sortedPhotos, afterPhotoId]);

  const sortedMeasurements = useMemo(
    () => [...measurements].sort((a, b) => a.dateISO.localeCompare(b.dateISO)),
    [measurements]
  );

  const firstMeasurement = sortedMeasurements[0] ?? null;
  const latestMeasurement =
    sortedMeasurements[sortedMeasurements.length - 1] ?? null;

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const toNum = (s: string) => (s.trim() ? Number(s) : undefined);
    const entry: Omit<MensurationRecord, 'id'> = {
      dateISO: mDate,
      poitrineCm: toNum(poitrine),
      tailleCm: toNum(taille),
      brasCm: toNum(bras),
      cuisseCm: toNum(cuisse),
      epaulesCm: toNum(epaules),
    };
    if (
      !entry.poitrineCm &&
      !entry.tailleCm &&
      !entry.brasCm &&
      !entry.cuisseCm &&
      !entry.epaulesCm
    ) {
      return;
    }
    await onAddMeasurement(entry);
    setPoitrine('');
    setTaille('');
    setBras('');
    setCuisse('');
    setEpaules('');
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1080);
      await onAddPhoto({
        dateISO: photoDate,
        dataUrl,
        poidsKg: currentWeightKg,
        note: photoNote.trim() || undefined,
      });
      setPhotoNote('');
    } catch {
      // Évite tout crash si la photo est corrompue ou IndexedDB saturé
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* ====================================================================
       * 1. MENSURATIONS CORPORELLES (cm) + ÉCART DEPUIS LA 1ÈRE MESURE
       * ==================================================================== */}
      <section className="repzy-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Ruler className="w-4 h-4 text-[var(--accent)]" />
            Mensurations Corporelles (cm)
          </h3>
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            {sortedMeasurements.length} relevé
            {sortedMeasurements.length > 1 ? 's' : ''}
          </span>
        </div>

        {/* Cartes d'évolution depuis la première mesure */}
        {latestMeasurement && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-nums">
            {MEASUREMENT_FIELDS.map(({ key, label }) => {
              const latestVal = latestMeasurement[key];
              const firstVal = firstMeasurement?.[key];
              const delta =
                latestVal !== undefined &&
                firstVal !== undefined &&
                sortedMeasurements.length >= 2
                  ? Math.round((latestVal - firstVal) * 10) / 10
                  : null;

              return (
                <div
                  key={key}
                  className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-center"
                >
                  <span className="text-[10px] uppercase font-semibold text-[var(--text-secondary)] block">
                    {label}
                  </span>
                  <strong className="text-sm font-black mt-0.5 block">
                    {latestVal !== undefined ? `${latestVal} cm` : '—'}
                  </strong>
                  {delta !== null && (
                    <span
                      className={`text-[10px] font-bold ${
                        delta === 0
                          ? 'text-[var(--text-muted)]'
                          : 'text-[var(--accent)]'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta} cm
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Formulaire de saisie rapide */}
        <form onSubmit={handleSaveMeasurement} className="space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="repzy-input text-xs py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                Poitrine (cm)
              </label>
              <input
                type="number"
                step="0.5"
                min={40}
                max={200}
                placeholder="ex. 98"
                value={poitrine}
                onChange={(e) => setPoitrine(e.target.value)}
                className="repzy-input text-xs py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                Taille (cm)
              </label>
              <input
                type="number"
                step="0.5"
                min={40}
                max={200}
                placeholder="ex. 78"
                value={taille}
                onChange={(e) => setTaille(e.target.value)}
                className="repzy-input text-xs py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                Bras (cm)
              </label>
              <input
                type="number"
                step="0.5"
                min={15}
                max={80}
                placeholder="ex. 36"
                value={bras}
                onChange={(e) => setBras(e.target.value)}
                className="repzy-input text-xs py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                Cuisse (cm)
              </label>
              <input
                type="number"
                step="0.5"
                min={25}
                max={120}
                placeholder="ex. 56"
                value={cuisse}
                onChange={(e) => setCuisse(e.target.value)}
                className="repzy-input text-xs py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                Épaules (cm)
              </label>
              <input
                type="number"
                step="0.5"
                min={60}
                max={200}
                placeholder="ex. 116"
                value={epaules}
                onChange={(e) => setEpaules(e.target.value)}
                className="repzy-input text-xs py-2 tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="repzy-btn-secondary w-full py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
            Enregistrer mes mensurations
          </button>
        </form>

        {/* Historique compact des mensurations */}
        {sortedMeasurements.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-1 max-h-40 overflow-y-auto">
            {[...sortedMeasurements].reverse().map((m) => (
              <div
                key={m.id ?? m.dateISO}
                className="flex items-center justify-between text-[11px] py-1 px-2 rounded-lg hover:bg-[var(--bg-elevated)]/40 tabular-nums"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-[var(--text-primary)]">
                    {m.dateISO}
                  </strong>
                  {m.poitrineCm && <span>Poit. {m.poitrineCm}</span>}
                  {m.tailleCm && <span>Taille {m.tailleCm}</span>}
                  {m.brasCm && <span>Bras {m.brasCm}</span>}
                  {m.cuisseCm && <span>Cuisse {m.cuisseCm}</span>}
                  {m.epaulesCm && <span>Ép. {m.epaulesCm}</span>}
                </div>
                {m.id !== undefined && (
                  <button
                    type="button"
                    onClick={() => onDeleteMeasurement(m.id!)}
                    aria-label="Supprimer cette mensuration"
                    className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ====================================================================
       * 2. COFFRE-FORT PHOTO AVANT / APRÈS (100 % LOCAL INDEXEDDB)
       * ==================================================================== */}
      <section className="repzy-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Camera className="w-4 h-4 text-[var(--accent)]" />
            Coffre-fort Photo Avant / Après
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <Lock className="w-3 h-3" /> 100 % Local
          </span>
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          Vos photos sont compressées localement et restent strictement stockées
          dans votre téléphone (100 % privées, jamais envoyées en ligne).
        </p>

        {/* Ajout de photo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="date"
            value={photoDate}
            onChange={(e) => setPhotoDate(e.target.value)}
            className="repzy-input text-xs py-2 tabular-nums"
          />
          <input
            type="text"
            placeholder="Note (ex: Semaine 1, à jeun)"
            value={photoNote}
            onChange={(e) => setPhotoNote(e.target.value)}
            className="repzy-input text-xs py-2"
          />
          <label className="repzy-btn-primary py-2 px-3 text-xs flex items-center justify-center gap-1.5 cursor-pointer">
            <Camera className="w-3.5 h-3.5" />
            {uploadingPhoto ? 'Compression…' : 'Ajouter une photo'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </label>
        </div>

        {/* Comparateur interactif Avant / Après à curseur glissant */}
        {sortedPhotos.length >= 2 && resolvedBefore && resolvedAfter && (
          <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold flex items-center gap-1.5 text-[var(--accent)]">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Comparateur Avant / Après
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Glissez le curseur
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Date photo Avant"
                value={resolvedBefore.id ?? ''}
                onChange={(e) => setBeforePhotoId(Number(e.target.value))}
                className="repzy-input text-xs py-1.5 tabular-nums"
              >
                {sortedPhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    Avant : {p.dateISO}
                    {p.poidsKg ? ` (${p.poidsKg} kg)` : ''}
                  </option>
                ))}
              </select>
              <select
                aria-label="Date photo Après"
                value={resolvedAfter.id ?? ''}
                onChange={(e) => setAfterPhotoId(Number(e.target.value))}
                className="repzy-input text-xs py-1.5 tabular-nums"
              >
                {sortedPhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    Après : {p.dateISO}
                    {p.poidsKg ? ` (${p.poidsKg} kg)` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Zone de superposition avec clip-path dynamique */}
            <div className="relative w-full aspect-[3/4] max-h-96 rounded-xl overflow-hidden bg-black border border-[var(--border-subtle)] select-none">
              <img
                src={resolvedAfter.dataUrl}
                alt={`Après (${resolvedAfter.dateISO})`}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <img
                src={resolvedBefore.dataUrl}
                alt={`Avant (${resolvedBefore.dateISO})`}
                style={{
                  clipPath: `inset(0 ${100 - sliderPct}% 0 0)`,
                }}
                className="absolute inset-0 w-full h-full object-cover"
              />

              {/* Ligne de séparation verticale verte */}
              <div
                style={{ left: `${sliderPct}%` }}
                className="absolute inset-y-0 w-0.5 bg-[var(--accent)] shadow-[0_0_8px_rgba(78,227,136,0.9)] pointer-events-none"
              />

              {/* Badges dates */}
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold tabular-nums">
                AVANT · {resolvedBefore.dateISO}
              </span>
              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 text-[var(--accent)] text-[10px] font-bold tabular-nums">
                APRÈS · {resolvedAfter.dateISO}
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              value={sliderPct}
              aria-label="Curseur comparateur Avant / Après"
              onChange={(e) => setSliderPct(Number(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>
        )}

        {/* Galerie miniature locale */}
        {sortedPhotos.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
            {sortedPhotos.map((p) => (
              <div
                key={p.id}
                className="relative group rounded-xl overflow-hidden aspect-square border border-[var(--border-subtle)] bg-[var(--bg-main)]"
              >
                <img
                  src={p.dataUrl}
                  alt={`Progression ${p.dateISO}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold tabular-nums">
                  {p.dateISO.slice(5)}
                </span>
                {p.id !== undefined && (
                  <button
                    type="button"
                    onClick={() => onDeletePhoto(p.id!)}
                    aria-label="Supprimer cette photo"
                    className="absolute top-1 right-1 p-1 rounded-md bg-black/75 text-white hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

