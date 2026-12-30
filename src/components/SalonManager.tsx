import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, MessageSquare, Phone, Plus, Trash2, Users } from "lucide-react";
import {
  AppointmentStatus,
  SalonAppointment,
  SalonData,
  computeSalonReport,
  computeWinBackCustomers,
  loadSalonData,
  saveSalonData,
} from "../lib/salonStore";
import { toPersianDigits } from "../lib/presets";

interface SalonManagerProps {
  brandName?: string;
  onNotify: (msg: string) => void;
}

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: "در انتظار",
  arrived: "آمد",
  no_show: "نیامد",
  cancelled: "لغو",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function formatToman(value: number): string {
  return `${toPersianDigits(Math.round(value).toLocaleString("en-US"))} تومان`;
}

export const SalonManager: React.FC<SalonManagerProps> = ({ brandName, onNotify }) => {
  const [data, setData] = useState<SalonData>(() => loadSalonData());

  // Appointment form
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [staffId, setStaffId] = useState(() => loadSalonData().staff[0]?.id || "");
  const [date, setDate] = useState(todayIso);
  const [time, setTime] = useState("11:00");
  const [service, setService] = useState("رنگ و مش");
  const [amount, setAmount] = useState("");

  // Staff form
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffCommission, setNewStaffCommission] = useState("40");

  // Date-range report filter
  const [fromDate, setFromDate] = useState(() => daysAgoIso(30));
  const [toDate, setToDate] = useState(todayIso);

  useEffect(() => {
    saveSalonData(data);
  }, [data]);

  const report = useMemo(
    () => computeSalonReport(data.appointments, fromDate, toDate),
    [data.appointments, fromDate, toDate]
  );

  const winBackList = useMemo(
    () => computeWinBackCustomers(data.appointments, data.winBackDays, todayIso()),
    [data.appointments, data.winBackDays]
  );

  const handleAddAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    if (!cleanName) {
      onNotify("لطفاً نام مشتری را وارد کنید.");
      return;
    }
    const staff = data.staff.find((s) => s.id === staffId) || data.staff[0];
    const appt: SalonAppointment = {
      id: `ap_${Date.now()}`,
      customerName: cleanName,
      phone: phone.trim(),
      staffId: staff?.id || "",
      staffName: staff?.name || "نامشخص",
      commissionPercentSnapshot: staff?.commissionPercent ?? 0,
      date,
      time,
      service: service.trim() || "خدمات زیبایی",
      status: "pending",
      amount: Math.max(0, Math.round(Number(amount) || 0)),
      createdAt: Date.now(),
    };
    setData((prev) => ({
      ...prev,
      appointments: [appt, ...prev.appointments],
    }));
    setCustomerName("");
    setPhone("");
    setAmount("");
    onNotify(`نوبت «${cleanName}» روی دستگاه ثبت شد.`);
  };

  const handleUpdateStatus = (id: string, status: AppointmentStatus) => {
    setData((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status } : a)),
    }));
  };

  const handleUpdateAmount = (id: string, value: string) => {
    const num = Math.max(0, Math.round(Number(value) || 0));
    setData((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === id ? { ...a, amount: num } : a)),
    }));
  };

  const handleDeleteAppointment = (id: string) => {
    setData((prev) => ({
      ...prev,
      appointments: prev.appointments.filter((a) => a.id !== id),
    }));
    onNotify("نوبت حذف شد.");
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newStaffName.trim();
    if (!clean) return;
    const pct = Math.min(100, Math.max(0, Number(newStaffCommission) || 0));
    const member = { id: `st_${Date.now()}`, name: clean, commissionPercent: pct };
    setData((prev) => ({ ...prev, staff: [...prev.staff, member] }));
    if (!staffId) setStaffId(member.id);
    setNewStaffName("");
    onNotify(`پرسنل «${clean}» اضافه شد.`);
  };

  const handleDeleteStaff = (id: string) => {
    setData((prev) => ({ ...prev, staff: prev.staff.filter((s) => s.id !== id) }));
  };

  const buildWinBackSmsHref = (name: string, phoneNum: string, lastService: string) => {
    const salonLabel = brandName?.trim() || "سالن زیبایی توانا";
    const text = `سلام ${name} عزیز، از طرف ${salonLabel} مزاحم می‌شویم. مدتی از آخرین مراجعه شما (${lastService}) گذشته؛ خوشحال می‌شویم برای رزرو نوبت جدید در خدمتتان باشیم.`;
    return `sms:${phoneNum}?body=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#382B20] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#EAD9B7]">
            مدیریت آفلاین سالن و نوبت‌دهی
          </h1>
          <p className="mt-1 text-xs text-[#C9BBA6]">
            نوبت‌ها، پورسانت پرسنل، گزارش درآمد و لیست بازگشت مشتری بدون اینترنت و فقط روی این دستگاه ذخیره می‌شوند.
          </p>
        </div>
        <span className="rounded-lg border border-[#382B20] bg-[#16120F] px-3 py-1.5 text-xs text-[#EAD9B7] tabular-nums">
          {toPersianDigits(data.appointments.length)} نوبت ثبت‌شده
        </span>
      </div>

      {/* Date-Range Report KPIs */}
      <section className="rounded-xl border border-[#382B20] bg-[#16120F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#EAD9B7] flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#D4AF37]" />
            <span>گزارش عملکرد بازه‌ای</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-[#C9BBA6]">
              <span>از</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-md border border-[#382B20] bg-[#0F0C0A] px-2 py-1 text-xs text-[#F5EFE6]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#C9BBA6]">
              <span>تا</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-md border border-[#382B20] bg-[#0F0C0A] px-2 py-1 text-xs text-[#F5EFE6]"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: "کل نوبت‌ها", value: toPersianDigits(report.total) },
            { label: "آمده", value: toPersianDigits(report.arrived) },
            { label: "نیامد", value: toPersianDigits(report.noShow) },
            { label: "مشتریان یکتا", value: toPersianDigits(report.uniqueCustomers) },
            { label: "درآمد دریافتی", value: formatToman(report.revenue) },
            { label: "جمع پورسانت", value: formatToman(report.commission) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-[#2B2119] bg-[#120E0B] p-3"
            >
              <span className="block text-[11px] text-[#9C8E79]">{stat.label}</span>
              <span className="mt-1 block text-sm font-bold text-[#EAD9B7] tabular-nums">
                {stat.value}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Appointments Form & List */}
        <section className="lg:col-span-8 space-y-5">
          <form
            onSubmit={handleAddAppointment}
            className="rounded-xl border border-[#382B20] bg-[#16120F] p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-[#EAD9B7]">ثبت نوبت جدید</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="نام مشتری"
                className="rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09120000000"
                className="rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              >
                {data.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({toPersianDigits(s.commissionPercent)}٪)
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <input
                type="text"
                value={service}
                onChange={(e) => setService(e.target.value)}
                placeholder="خدمت (مثلاً: رنگ و مش)"
                className="rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="مبلغ تخمینی / دریافتی (تومان)"
                className="w-full sm:w-64 rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B0A09] hover:bg-[#E5C55C] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ثبت نوبت</span>
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[#382B20] bg-[#16120F] overflow-hidden">
            <div className="border-b border-[#382B20] px-5 py-3 text-sm font-semibold text-[#EAD9B7]">
              فهرست نوبت‌ها
            </div>
            {data.appointments.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-[#9C8E79]">
                هنوز نوبتی ثبت نشده است. اولین نوبت را از فرم بالا اضافه کنید.
              </div>
            ) : (
              <div className="divide-y divide-[#2B2119] max-h-[460px] overflow-y-auto">
                {data.appointments.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                  >
                    <div className="min-w-[180px]">
                      <div className="font-semibold text-[#F5EFE6]">{a.customerName}</div>
                      <div className="mt-0.5 text-[11px] text-[#9C8E79]">
                        {a.service} · {a.staffName} ({toPersianDigits(a.commissionPercentSnapshot)}٪) · {a.date} {a.time}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={a.status}
                        onChange={(e) =>
                          handleUpdateStatus(a.id, e.target.value as AppointmentStatus)
                        }
                        className="rounded-md border border-[#382B20] bg-[#0F0C0A] px-2 py-1 text-[11px] text-[#EAD9B7]"
                      >
                        {(Object.keys(STATUS_LABELS) as AppointmentStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>

                      {a.status === "arrived" && (
                        <input
                          type="number"
                          min={0}
                          value={a.amount}
                          onChange={(e) => handleUpdateAmount(a.id, e.target.value)}
                          aria-label="مبلغ دریافتی"
                          className="w-28 rounded-md border border-[#382B20] bg-[#0F0C0A] px-2 py-1 text-[11px] text-[#F5EFE6]"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteAppointment(a.id)}
                        aria-label="حذف نوبت"
                        className="rounded-md p-1.5 text-[#9C8E79] hover:bg-[#241C16] hover:text-[#EAD9B7] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Staff & Win-Back Column */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Staff */}
          <div className="rounded-xl border border-[#382B20] bg-[#16120F] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#EAD9B7] flex items-center gap-2">
              <Users className="h-4 w-4 text-[#D4AF37]" />
              <span>پرسنل و درصد پورسانت</span>
            </h2>
            <p className="text-[11px] text-[#9C8E79]">
              درصد پورسانت هنگام ثبت نوبت ذخیره می‌شود تا تغییر بعدی، محاسبه نوبت‌های قبلی را عوض نکند.
            </p>
            <div className="divide-y divide-[#2B2119]">
              {data.staff.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                  <span className="text-[#F5EFE6]">{s.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[#E5C55C] tabular-nums">
                      {toPersianDigits(s.commissionPercent)}٪
                    </span>
                    {data.staff.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(s.id)}
                        aria-label="حذف پرسنل"
                        className="text-[#9C8E79] hover:text-[#EAD9B7] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddStaff} className="flex items-center gap-2 pt-2">
              <input
                type="text"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="نام همکار"
                className="flex-1 min-w-0 rounded-lg border border-[#382B20] bg-[#0F0C0A] px-2.5 py-1.5 text-xs text-[#F5EFE6]"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={newStaffCommission}
                onChange={(e) => setNewStaffCommission(e.target.value)}
                aria-label="درصد پورسانت"
                className="w-16 rounded-lg border border-[#382B20] bg-[#0F0C0A] px-2 py-1.5 text-xs text-[#F5EFE6]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#0B0A09] cursor-pointer"
              >
                افزودن
              </button>
            </form>
          </div>

          {/* Win-Back Customers */}
          <div className="rounded-xl border border-[#382B20] bg-[#16120F] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#EAD9B7]">بازگشت مشتری</h2>
              <label className="flex items-center gap-1.5 text-[11px] text-[#C9BBA6]">
                <span>بیش از</span>
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={data.winBackDays}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      winBackDays: Math.min(365, Math.max(7, Number(e.target.value) || 45)),
                    }))
                  }
                  className="w-14 rounded border border-[#382B20] bg-[#0F0C0A] px-1.5 py-0.5 text-[11px] text-[#F5EFE6]"
                />
                <span>روز</span>
              </label>
            </div>
            {winBackList.length === 0 ? (
              <p className="text-xs text-[#9C8E79]">
                فعلاً مشتری نیازمند پیگیری وجود ندارد.
              </p>
            ) : (
              <div className="divide-y divide-[#2B2119] max-h-60 overflow-y-auto">
                {winBackList.map((c) => (
                  <div key={`${c.customerName}-${c.phone}`} className="py-2.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F5EFE6]">{c.customerName}</span>
                      <span className="text-[10px] text-[#E5C55C]">
                        {c.reason === "no_show_only"
                          ? "فقط غیبت داشته"
                          : `${toPersianDigits(c.daysSinceLastVisit || 0)} روز گذشته`}
                      </span>
                    </div>
                    {c.phone && (
                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex items-center gap-1 rounded border border-[#382B20] px-2 py-1 text-[10px] text-[#EAD9B7] hover:border-[#D4AF37]"
                        >
                          <Phone className="h-3 w-3" />
                          <span>تماس</span>
                        </a>
                        <a
                          href={buildWinBackSmsHref(c.customerName, c.phone, c.lastService)}
                          className="inline-flex items-center gap-1 rounded border border-[#382B20] px-2 py-1 text-[10px] text-[#EAD9B7] hover:border-[#D4AF37]"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>پیامک آماده</span>
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
