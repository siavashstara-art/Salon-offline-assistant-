// ============================================================
// src/lib/salonStore.ts
// مدیریت سالن آفلاین (نوبت‌دهی، پرسنل، پورسانت، گزارش و بازگشت مشتری)
// ذخیره‌سازی محلی روی دستگاه بدون نیاز به سرور
// ============================================================

export type AppointmentStatus = "pending" | "arrived" | "no_show" | "cancelled";

export interface StaffMember {
  id: string;
  name: string;
  commissionPercent: number; // 0 .. 100
}

export interface SalonAppointment {
  id: string;
  customerName: string;
  phone: string;
  staffId: string;
  staffName: string;
  commissionPercentSnapshot: number; // Locked at booking time
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  service: string;
  status: AppointmentStatus;
  amount: number; // Toman received when status === "arrived"
  createdAt: number;
}

export interface SalonData {
  staff: StaffMember[];
  appointments: SalonAppointment[];
  winBackDays: number;
}

export interface SalonReport {
  total: number;
  arrived: number;
  noShow: number;
  cancelled: number;
  pending: number;
  revenue: number;
  commission: number;
  uniqueCustomers: number;
}

export interface WinBackCandidate {
  customerName: string;
  phone: string;
  reason: "inactive" | "no_show_only";
  daysSinceLastVisit: number | null;
  lastService: string;
}

export const SALON_STORAGE_KEY = "tavana_salon_v1";

export function createDefaultSalonData(): SalonData {
  return {
    staff: [
      { id: "st_1", name: "سارا محمدی (رنگ و مش)", commissionPercent: 40 },
      { id: "st_2", name: "نگین رضایی (میکاپ)", commissionPercent: 45 },
    ],
    appointments: [],
    winBackDays: 45,
  };
}

export function loadSalonData(): SalonData {
  try {
    const raw = window.localStorage.getItem(SALON_STORAGE_KEY);
    if (!raw) return createDefaultSalonData();
    const parsed = JSON.parse(raw) as Partial<SalonData>;
    const staff = Array.isArray(parsed.staff)
      ? parsed.staff
          .filter((s) => s && typeof s.name === "string" && s.name.trim())
          .map((s) => ({
            id: String(s.id || `st_${Date.now()}`),
            name: String(s.name).trim().slice(0, 80),
            commissionPercent: Math.min(100, Math.max(0, Number(s.commissionPercent) || 0)),
          }))
      : createDefaultSalonData().staff;

    const validStatuses = new Set<AppointmentStatus>([
      "pending",
      "arrived",
      "no_show",
      "cancelled",
    ]);
    const appointments = Array.isArray(parsed.appointments)
      ? parsed.appointments
          .filter((a) => a && typeof a.customerName === "string" && a.customerName.trim())
          .map((a) => ({
            id: String(a.id || `ap_${Date.now()}`),
            customerName: String(a.customerName).trim().slice(0, 80),
            phone: String(a.phone || "").trim().slice(0, 20),
            staffId: String(a.staffId || ""),
            staffName: String(a.staffName || "").trim().slice(0, 80),
            commissionPercentSnapshot: Math.min(
              100,
              Math.max(0, Number(a.commissionPercentSnapshot) || 0)
            ),
            date: String(a.date || "").slice(0, 10),
            time: String(a.time || "10:00").slice(0, 5),
            service: String(a.service || "").trim().slice(0, 80),
            status: validStatuses.has(a.status) ? a.status : "pending",
            amount: Math.max(0, Math.round(Number(a.amount) || 0)),
            createdAt: typeof a.createdAt === "number" ? a.createdAt : Date.now(),
          }))
      : [];

    const winBackDays = Math.min(
      365,
      Math.max(7, Math.round(Number(parsed.winBackDays) || 45))
    );

    return { staff, appointments, winBackDays };
  } catch {
    return createDefaultSalonData();
  }
}

export function saveSalonData(data: SalonData): void {
  try {
    window.localStorage.setItem(SALON_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function computeSalonReport(
  appointments: SalonAppointment[],
  fromDate: string,
  toDate: string
): SalonReport {
  const filtered = appointments.filter((a) => {
    if (!a.date) return false;
    if (fromDate && a.date < fromDate) return false;
    if (toDate && a.date > toDate) return false;
    return true;
  });

  let arrived = 0;
  let noShow = 0;
  let cancelled = 0;
  let pending = 0;
  let revenue = 0;
  let commission = 0;
  const visitedKeys = new Set<string>();

  for (const a of filtered) {
    if (a.status === "arrived") {
      arrived += 1;
      revenue += a.amount;
      commission += Math.round((a.amount * a.commissionPercentSnapshot) / 100);
      visitedKeys.add((a.phone || a.customerName).trim().toLowerCase());
    } else if (a.status === "no_show") {
      noShow += 1;
    } else if (a.status === "cancelled") {
      cancelled += 1;
    } else {
      pending += 1;
    }
  }

  return {
    total: filtered.length,
    arrived,
    noShow,
    cancelled,
    pending,
    revenue,
    commission,
    uniqueCustomers: visitedKeys.size,
  };
}

export function computeWinBackCustomers(
  appointments: SalonAppointment[],
  winBackDays: number,
  todayIso: string
): WinBackCandidate[] {
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(todayMs)) return [];

  const groups = new Map<
    string,
    {
      name: string;
      phone: string;
      lastArrivedMs: number | null;
      lastService: string;
      hasNoShow: boolean;
      hasFutureBooking: boolean;
    }
  >();

  for (const a of appointments) {
    const key = (a.phone || a.customerName).trim().toLowerCase();
    if (!key) continue;
    const entry = groups.get(key) || {
      name: a.customerName,
      phone: a.phone,
      lastArrivedMs: null,
      lastService: a.service,
      hasNoShow: false,
      hasFutureBooking: false,
    };
    const apptMs = Date.parse(`${a.date}T00:00:00Z`);
    if (a.status === "pending" && Number.isFinite(apptMs) && apptMs >= todayMs) {
      entry.hasFutureBooking = true;
    }
    if (a.status === "arrived" && Number.isFinite(apptMs)) {
      if (entry.lastArrivedMs === null || apptMs > entry.lastArrivedMs) {
        entry.lastArrivedMs = apptMs;
        entry.lastService = a.service || entry.lastService;
      }
    }
    if (a.status === "no_show") {
      entry.hasNoShow = true;
      if (!entry.lastService) entry.lastService = a.service;
    }
    groups.set(key, entry);
  }

  const results: WinBackCandidate[] = [];
  for (const g of groups.values()) {
    if (g.hasFutureBooking) continue;
    if (g.lastArrivedMs !== null) {
      const days = Math.floor((todayMs - g.lastArrivedMs) / 86_400_000);
      if (days >= winBackDays) {
        results.push({
          customerName: g.name,
          phone: g.phone,
          reason: "inactive",
          daysSinceLastVisit: days,
          lastService: g.lastService,
        });
      }
    } else if (g.hasNoShow) {
      results.push({
        customerName: g.name,
        phone: g.phone,
        reason: "no_show_only",
        daysSinceLastVisit: null,
        lastService: g.lastService,
      });
    }
  }

  return results.sort(
    (a, b) => (b.daysSinceLastVisit ?? 9999) - (a.daysSinceLastVisit ?? 9999)
  );
}
