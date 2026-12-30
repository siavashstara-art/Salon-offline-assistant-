import test from "node:test";
import assert from "node:assert/strict";
import { normalizeParams, DEFAULT_PARAMS } from "../src/lib/beautyProfile";
import { normalizeOverlayState } from "../src/lib/accessoriesEngine";
import {
  computeSalonReport,
  computeWinBackCustomers,
  SalonAppointment,
} from "../src/lib/salonStore";
import { countActiveParams, formatSignedValue, toPersianDigits } from "../src/lib/presets";

test("normalizeParams clamps out-of-range numbers and strips invalid enum values", () => {
  const result = normalizeParams({
    smoothing: 999,
    brightness: -200,
    bgMode: "invalid" as never,
    bgBackdropId: "nope" as never,
    noseSlim: 42.6,
  });
  assert.equal(result.smoothing, 100);
  assert.equal(result.brightness, -50);
  assert.equal(result.bgMode, "none");
  assert.equal(result.bgBackdropId, "boutique");
  assert.equal(result.noseSlim, 43);
});

test("normalizeOverlayState protects against invalid coordinates and lens ids", () => {
  const result = normalizeOverlayState({
    lens: { colorId: "hacked", x: 5, y: -2, spread: 9, size: 0, opacity: 99 },
    privacy: { facePixelate: 1, faceBlur: 0, faceRadius: 4, blockSize: 1 },
  });
  assert.equal(result.lens.colorId, "none");
  assert.equal(result.lens.x, 0.95);
  assert.equal(result.lens.y, 0.05);
  assert.equal(result.privacy.facePixelate, true);
  assert.equal(result.privacy.faceBlur, false);
  assert.equal(result.privacy.faceRadius, 0.35);
  assert.equal(result.privacy.blockSize, 6);
});

test("presets helpers format Persian digits, signed values, and active param counts", () => {
  assert.equal(toPersianDigits(12345), "۱۲۳۴۵");
  assert.equal(formatSignedValue(12), "+12");
  assert.equal(formatSignedValue(-5), "−5");
  assert.equal(formatSignedValue(0), "0");
  assert.equal(countActiveParams(DEFAULT_PARAMS), 0);
  assert.equal(countActiveParams({ ...DEFAULT_PARAMS, smoothing: 20, bgMode: "blur" }), 2);
});

test("computeSalonReport calculates revenue, commission snapshot, and unique arrived customers", () => {
  const appts: SalonAppointment[] = [
    {
      id: "1",
      customerName: "مریم",
      phone: "09120000001",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 40,
      date: "2026-12-01",
      time: "10:00",
      service: "رنگ",
      status: "arrived",
      amount: 1_000_000,
      createdAt: 1,
    },
    {
      id: "2",
      customerName: "مریم",
      phone: "09120000001",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 50,
      date: "2026-12-10",
      time: "12:00",
      service: "میکاپ",
      status: "arrived",
      amount: 2_000_000,
      createdAt: 2,
    },
    {
      id: "3",
      customerName: "زهرا",
      phone: "09120000002",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 40,
      date: "2026-12-15",
      time: "14:00",
      service: "براشینگ",
      status: "no_show",
      amount: 500_000,
      createdAt: 3,
    },
  ];
  const report = computeSalonReport(appts, "2026-12-01", "2026-12-31");
  assert.equal(report.total, 3);
  assert.equal(report.arrived, 2);
  assert.equal(report.noShow, 1);
  assert.equal(report.uniqueCustomers, 1);
  assert.equal(report.revenue, 3_000_000);
  assert.equal(report.commission, 1_400_000);
});

test("computeWinBackCustomers finds inactive and no-show-only customers without future bookings", () => {
  const appts: SalonAppointment[] = [
    {
      id: "1",
      customerName: "الهام",
      phone: "09121111111",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 40,
      date: "2026-10-01",
      time: "10:00",
      service: "کوتاهی",
      status: "arrived",
      amount: 400_000,
      createdAt: 1,
    },
    {
      id: "2",
      customerName: "نرگس",
      phone: "09122222222",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 40,
      date: "2026-12-01",
      time: "10:00",
      service: "رنگ",
      status: "no_show",
      amount: 0,
      createdAt: 2,
    },
    {
      id: "3",
      customerName: "شیما",
      phone: "09123333333",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 40,
      date: "2026-09-01",
      time: "10:00",
      service: "پاکسازی",
      status: "arrived",
      amount: 600_000,
      createdAt: 3,
    },
    {
      id: "4",
      customerName: "شیما",
      phone: "09123333333",
      staffId: "s1",
      staffName: "سارا",
      commissionPercentSnapshot: 40,
      date: "2026-12-30",
      time: "11:00",
      service: "ترمیم",
      status: "pending",
      amount: 600_000,
      createdAt: 4,
    },
  ];
  const winBack = computeWinBackCustomers(appts, 45, "2026-12-27");
  assert.equal(winBack.length, 2);
  assert.deepEqual(
    winBack.map((c) => `${c.customerName}:${c.reason}`).sort(),
    ["الهام:inactive", "نرگس:no_show_only"].sort()
  );
});
