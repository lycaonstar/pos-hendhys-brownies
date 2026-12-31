import { useEffect, useState } from 'react';
import { Calculator, Percent, Receipt } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { formatRupiah } from '../../utils/currencyUtils';
import { ToggleSwitch } from './ToggleSwitch';

const SAMPLE_SUBTOTAL = 100_000;

function parsePercentInput(raw: string): number {
  if (raw.trim() === '') return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

export function TaxFeesPanel() {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [taxEnabled, setTaxEnabled] = useState(settings.taxEnabled);
  const [taxRate, setTaxRate] = useState(settings.taxRate);
  const [serviceChargeEnabled, setServiceChargeEnabled] = useState(
    settings.serviceChargeEnabled,
  );
  const [serviceChargeRate, setServiceChargeRate] = useState(settings.serviceChargeRate);

  useEffect(() => {
    setTaxEnabled(settings.taxEnabled);
    setTaxRate(settings.taxRate);
    setServiceChargeEnabled(settings.serviceChargeEnabled);
    setServiceChargeRate(settings.serviceChargeRate);
  }, [
    settings.taxEnabled,
    settings.taxRate,
    settings.serviceChargeEnabled,
    settings.serviceChargeRate,
  ]);

  const sampleServiceCharge = serviceChargeEnabled
    ? Math.round((SAMPLE_SUBTOTAL * serviceChargeRate) / 100)
    : 0;
  const sampleTax = taxEnabled ? Math.round((SAMPLE_SUBTOTAL * taxRate) / 100) : 0;
  const sampleTotal = SAMPLE_SUBTOTAL + sampleServiceCharge + sampleTax;

  const handleSave = () => {
    updateSettings({
      taxEnabled,
      taxRate: parsePercentInput(String(taxRate)),
      serviceChargeEnabled,
      serviceChargeRate: parsePercentInput(String(serviceChargeRate)),
    });
    showToast('Pengaturan pajak & biaya berhasil disimpan.', 'success');
  };

  return (
    <div className="lg:col-span-9 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <section className="xl:col-span-7 bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Percent className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">Pajak &amp; Biaya</h2>
            <p className="text-xs text-[#6B6080]">
              Atur PPN dan biaya layanan tambahan yang dihitung otomatis di kasir.
            </p>
          </div>
        </div>

        {/* Pajak / PPN */}
        <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="tax-panel-enabled" className="min-w-0 cursor-pointer">
              <p className="text-sm font-semibold text-[#1F1633]">Pajak / PPN</p>
              <p className="text-xs text-[#6B6080]">
                Tambahkan persentase pajak ke setiap transaksi yang dibayar.
              </p>
            </label>
            <ToggleSwitch
              id="tax-panel-enabled"
              checked={taxEnabled}
              onChange={setTaxEnabled}
              ariaLabel="Aktifkan Pajak / PPN"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E9E4F5]">
            <label
              htmlFor="tax-panel-rate"
              className="text-xs font-semibold text-[#1F1633]"
            >
              Persentase Pajak (%)
            </label>
            <div className="relative flex items-center">
              <input
                id="tax-panel-rate"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(parsePercentInput(e.target.value))}
                disabled={!taxEnabled}
                className="w-24 rounded-xl border border-[#E9E4F5] bg-white pl-3 pr-7 py-2 text-sm font-bold text-[#1F1633] text-right tabular-nums focus:outline-none focus:border-[#6D28D9] disabled:opacity-45"
              />
              <span className="pointer-events-none absolute right-3 text-xs font-semibold text-[#6B6080]">
                %
              </span>
            </div>
          </div>
        </div>

        {/* Biaya Layanan / Tambahan */}
        <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="service-panel-enabled" className="min-w-0 cursor-pointer">
              <p className="text-sm font-semibold text-[#1F1633]">
                Biaya Layanan / Tambahan
              </p>
              <p className="text-xs text-[#6B6080]">
                Tambahkan biaya layanan (service charge) opsional pada total pesanan.
              </p>
            </label>
            <ToggleSwitch
              id="service-panel-enabled"
              checked={serviceChargeEnabled}
              onChange={setServiceChargeEnabled}
              ariaLabel="Aktifkan Biaya Layanan"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E9E4F5]">
            <label
              htmlFor="service-panel-rate"
              className="text-xs font-semibold text-[#1F1633]"
            >
              Persentase Biaya Layanan (%)
            </label>
            <div className="relative flex items-center">
              <input
                id="service-panel-rate"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={serviceChargeRate}
                onChange={(e) => setServiceChargeRate(parsePercentInput(e.target.value))}
                disabled={!serviceChargeEnabled}
                className="w-24 rounded-xl border border-[#E9E4F5] bg-white pl-3 pr-7 py-2 text-sm font-bold text-[#1F1633] text-right tabular-nums focus:outline-none focus:border-[#6D28D9] disabled:opacity-45"
              />
              <span className="pointer-events-none absolute right-3 text-xs font-semibold text-[#6B6080]">
                %
              </span>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E9E4F5] flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
          >
            Simpan Pajak &amp; Biaya
          </button>
        </div>
      </section>

      {/* Simulasi Perhitungan */}
      <aside className="xl:col-span-5 bg-white rounded-2xl border border-[#E9E4F5] p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-[14px] font-bold text-[#1F1633]">Simulasi Transaksi</h3>
            <p className="text-[11px] text-[#6B6080]">Contoh untuk subtotal Rp100.000</p>
          </div>
        </div>

        <div className="rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-[#6B6080]">
            <span>Subtotal</span>
            <span className="font-semibold text-[#1F1633] tabular-nums">
              {formatRupiah(SAMPLE_SUBTOTAL)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[#6B6080]">
            <span>
              Biaya Layanan {serviceChargeEnabled ? `(${serviceChargeRate}%)` : '(Nonaktif)'}
            </span>
            <span
              className={`font-semibold tabular-nums ${
                serviceChargeEnabled ? 'text-[#1F1633]' : 'text-[#6B6080]/60'
              }`}
            >
              {formatRupiah(sampleServiceCharge)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[#6B6080]">
            <span>Pajak / PPN {taxEnabled ? `(${taxRate}%)` : '(Nonaktif)'}</span>
            <span
              className={`font-semibold tabular-nums ${
                taxEnabled ? 'text-[#1F1633]' : 'text-[#6B6080]/60'
              }`}
            >
              {formatRupiah(sampleTax)}
            </span>
          </div>

          <div className="pt-2.5 border-t border-[#E9E4F5] flex items-center justify-between">
            <span className="font-bold text-[#1F1633] inline-flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-[#6D28D9]" />
              Total Bayar
            </span>
            <span className="text-lg font-extrabold text-[#2E1065] tabular-nums">
              {formatRupiah(sampleTotal)}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
