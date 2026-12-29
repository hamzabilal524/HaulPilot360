import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Response } from 'express';
import { db, nextSequenceId, UPLOADS_DIR } from '../db.ts';
import { getEffectiveCarrierId, recordAuditLog, requireAuth, requireRoles } from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import { getBillingConfigStatus, syncPerTruckSubscriptionQuantity } from '../billing.ts';
import { mapCarrierRow } from './auth.ts';
import { validateDocumentUpload, resolveDocumentStoragePath } from '../document-security.ts';
import { createNeonObjectStorage, getNeonStorageConfig } from '../object-storage.ts';
import { processPendingDocumentStorageCleanup } from '../document-cleanup.ts';

export const operationsRouter = express.Router();

operationsRouter.use(requireAuth);

operationsRouter.use((req: AuthenticatedRequest, res: Response, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.authUser?.role === 'SUPER_ADMIN') {
    next();
    return;
  }
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) {
    next();
    return;
  }
  const carrier = db.prepare('SELECT subscription_status FROM carriers WHERE id = ?').get(carrierId) as
    | { subscription_status: string }
    | undefined;
  if (!carrier) {
    res.status(404).json({ error: 'Carrier workspace not found.' });
    return;
  }
  if (['SUSPENDED', 'CANCELLED', 'LOCKED', 'EXPIRED'].includes(carrier.subscription_status)) {
    res.status(403).json({
      error: `Workspace subscription is ${carrier.subscription_status}. Reactivate subscription to modify records.`,
    });
    return;
  }
  next();
});

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function daysBetweenToday(targetDateStr: string): number {
  const target = new Date(targetDateStr).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.ceil((target - Date.now()) / 86400_000);
}

function computeDriverClocksFromLogs(logs: any[]) {
  const now = Date.now();
  const window8dStart = now - 8 * 86400_000;
  let drivingLast8dSec = 0;
  let onDutyLast8dSec = 0;
  let continuousDrivingSinceBreakSec = 0;
  let currentShiftElapsedSec = 0;

  // Walk chronologically
  const sorted = [...logs].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  for (const log of sorted) {
    const startMs = new Date(log.startTime).getTime();
    const endMs = log.endTime ? new Date(log.endTime).getTime() : now;
    if (endMs <= window8dStart) continue;
    const clampedStart = Math.max(startMs, window8dStart);
    const durSec = Math.max(0, Math.floor((endMs - clampedStart) / 1000));

    if (log.status === 'DRIVING') {
      drivingLast8dSec += durSec;
      onDutyLast8dSec += durSec;
      continuousDrivingSinceBreakSec += durSec;
      currentShiftElapsedSec += durSec;
    } else if (log.status === 'ON_DUTY_NOT_DRIVING') {
      onDutyLast8dSec += durSec;
      currentShiftElapsedSec += durSec;
    } else if (log.status === 'OFF_DUTY' || log.status === 'SLEEPER_BERTH') {
      if (durSec >= 30 * 60) {
        continuousDrivingSinceBreakSec = 0;
      }
      if (durSec >= 10 * 3600) {
        currentShiftElapsedSec = 0;
      }
    }
  }

  return {
    drivingTimeRemainingSec: Math.max(0, 11 * 3600 - continuousDrivingSinceBreakSec),
    shiftTimeRemainingSec: Math.max(0, 14 * 3600 - currentShiftElapsedSec),
    cycleTimeRemainingSec: Math.max(0, 70 * 3600 - onDutyLast8dSec),
    breakDueInSec: Math.max(0, 8 * 3600 - continuousDrivingSinceBreakSec),
  };
}

export function buildCarrierWorkspaceState(carrierId: string, authEmail?: string) {
  const carrierRow = db.prepare('SELECT * FROM carriers WHERE id = ?').get(carrierId) as Record<string, any> | undefined;
  if (!carrierRow) return null;

  const activeCarrier = mapCarrierRow(carrierRow);

  const drivers = db
    .prepare('SELECT * FROM drivers WHERE carrier_id = ? ORDER BY created_at DESC')
    .all(carrierId)
    .map((d: any) => ({
      id: d.id,
      carrierId: d.carrier_id,
      driverNumber: d.driver_number,
      name: d.name,
      email: d.email,
      phone: d.phone,
      cdlNumber: d.cdl_number,
      cdlState: d.cdl_state,
      cdlClass: d.cdl_class,
      endorsements: safeJsonParse(d.endorsements_json, []),
      restrictions: safeJsonParse(d.restrictions_json, []),
      medCardExpiry: d.med_card_expiry,
      cdlExpiry: d.cdl_expiry,
      experienceYears: Number(d.experience_years),
      assignedTruckId: d.assigned_truck_id || undefined,
      currentDutyStatus: d.current_duty_status,
      statusSince: d.status_since,
      homeTerminal: d.home_terminal,
      preferredRegion: d.preferred_region,
      avatarUrl: d.avatar_url || undefined,
      role: d.role,
      emergencyContact: safeJsonParse(d.emergency_contact_json, { name: '', relationship: '', phone: '' }),
      payType: d.pay_type,
      payRate: Number(d.pay_rate),
    }));

  const trucks = db
    .prepare('SELECT * FROM trucks WHERE carrier_id = ? ORDER BY created_at DESC')
    .all(carrierId)
    .map((t: any) => ({
      id: t.id,
      carrierId: t.carrier_id,
      unitNumber: t.unit_number,
      vin: t.vin,
      make: t.make,
      model: t.model,
      year: Number(t.year),
      licensePlate: t.license_plate,
      state: t.state,
      odometer: Number(t.odometer),
      engineHours: Number(t.engine_hours),
      status: t.status,
      equipmentType: t.equipment_type || '53_DRY_VAN',
      boxLengthFeet: t.box_length_feet ? Number(t.box_length_feet) : undefined,
      assignedDriverId: t.assigned_driver_id || undefined,
      lastInspectionDate: t.last_inspection_date,
      fuelType: t.fuel_type,
      gpsConnected: Boolean(t.gps_connected),
      registrationExpiry: t.registration_expiry || '',
      insurancePolicyRef: t.insurance_policy_ref || '',
      specs: safeJsonParse(t.specs_json, {
        heightFeet: 13,
        heightInches: 6,
        widthInches: 102,
        lengthFeet: 72,
        grossWeightLbs: 80000,
        axles: 5,
        hazmatCertified: false,
      }),
      currentLocation: t.current_location_json ? safeJsonParse(t.current_location_json, null) : null,
    }));

  const trailers = db
    .prepare('SELECT * FROM trailers WHERE carrier_id = ? ORDER BY created_at DESC')
    .all(carrierId)
    .map((tr: any) => ({
      id: tr.id,
      carrierId: tr.carrier_id,
      unitNumber: tr.unit_number,
      type: tr.type,
      lengthFeet: Number(tr.length_feet),
      boxLengthFeet: tr.box_length_feet ? Number(tr.box_length_feet) : undefined,
      make: tr.make,
      year: Number(tr.year),
      licensePlate: tr.license_plate,
      state: tr.state,
      status: tr.status,
      assignedTruckId: tr.assigned_truck_id || undefined,
      currentLocation: tr.current_location,
    }));

  const loads = db
    .prepare('SELECT * FROM loads WHERE carrier_id = ? ORDER BY created_date DESC')
    .all(carrierId)
    .map((l: any) => ({
      id: l.id,
      carrierId: l.carrier_id,
      loadNumber: l.load_number,
      dispatchNumber: l.dispatch_number || undefined,
      brokerOrShipper: l.broker_or_shipper,
      brokerPhone: l.broker_phone,
      rate: Number(l.rate),
      miles: Number(l.miles),
      commodity: l.commodity,
      weightLbs: Number(l.weight_lbs),
      equipmentType: l.equipment_type,
      boxLengthFeet: l.box_length_feet ? Number(l.box_length_feet) : undefined,
      status: l.status,
      assignedDriverId: l.assigned_driver_id || undefined,
      assignedTruckId: l.assigned_truck_id || undefined,
      assignedTrailerId: l.assigned_trailer_id || undefined,
      stops: safeJsonParse(l.stops_json, []),
      referenceNumbers: safeJsonParse(l.reference_numbers_json, {}),
      specialInstructions: l.special_instructions,
      documents: safeJsonParse(l.documents_json, {}),
      settlementId: l.settlement_id || undefined,
      routeDistanceMeters: l.route_distance_meters ? Number(l.route_distance_meters) : undefined,
      routeDurationSec: l.route_duration_sec ? Number(l.route_duration_sec) : undefined,
      routePolyline: l.route_polyline || undefined,
      dispatcherId: l.dispatcher_id || undefined,
      dispatcherName: l.dispatcher_name || undefined,
      commissionRatePercent:
        l.commission_rate_percent !== null && l.commission_rate_percent !== undefined
          ? Number(l.commission_rate_percent)
          : 8,
      archived: Boolean(l.archived),
      updatedDate: l.updated_at || undefined,
      createdDate: l.created_date,
    }));

  const hosLogs = db
    .prepare('SELECT * FROM hos_logs WHERE carrier_id = ? ORDER BY start_time DESC')
    .all(carrierId)
    .map((h: any) => ({
      id: h.id,
      carrierId: h.carrier_id,
      driverId: h.driver_id,
      status: h.status,
      startTime: h.start_time,
      endTime: h.end_time || undefined,
      locationCity: h.location_city,
      locationState: h.location_state,
      odometer: Number(h.odometer),
      engineHours: Number(h.engine_hours),
      notes: h.notes || undefined,
      isCertified: Boolean(h.is_certified),
    }));

  const primaryDriverId =
    (authEmail ? drivers.find((d) => d.email?.toLowerCase() === authEmail.toLowerCase())?.id : undefined) ||
    drivers[0]?.id;
  const driverClocks = primaryDriverId
    ? computeDriverClocksFromLogs(hosLogs.filter((l) => l.driverId === primaryDriverId))
    : {
        drivingTimeRemainingSec: 11 * 3600,
        shiftTimeRemainingSec: 14 * 3600,
        cycleTimeRemainingSec: 70 * 3600,
        breakDueInSec: 8 * 3600,
      };

  const inspections = db
    .prepare('SELECT * FROM dvir_inspections WHERE carrier_id = ? ORDER BY date DESC')
    .all(carrierId)
    .map((d: any) => ({
      id: d.id,
      carrierId: d.carrier_id,
      type: d.type,
      date: d.date,
      driverId: d.driver_id,
      truckId: d.truck_id,
      trailerId: d.trailer_id || undefined,
      odometer: Number(d.odometer),
      locationCity: d.location_city,
      locationState: d.location_state,
      defects: safeJsonParse(d.defects_json, []),
      conditionSatisfactory: Boolean(d.condition_satisfactory),
      driverSignature: d.driver_signature,
      mechanicSignature: d.mechanic_signature || undefined,
    }));

  const fuelRecords = db
    .prepare('SELECT * FROM fuel_records WHERE carrier_id = ? ORDER BY date DESC')
    .all(carrierId)
    .map((f: any) => ({
      id: f.id,
      carrierId: f.carrier_id,
      driverId: f.driver_id,
      truckId: f.truck_id,
      date: f.date,
      stationName: f.station_name,
      city: f.city,
      state: f.state,
      gallons: Number(f.gallons),
      pricePerGallon: Number(f.price_per_gallon),
      totalCost: Number(f.total_cost),
      odometer: Number(f.odometer),
      fuelType: f.fuel_type,
      paymentMethod: f.payment_method,
      receiptNumber: f.receipt_number,
    }));

  const expenses = db
    .prepare('SELECT * FROM expenses WHERE carrier_id = ? ORDER BY date DESC')
    .all(carrierId)
    .map((e: any) => ({
      id: e.id,
      expenseNumber: e.expense_number,
      carrierId: e.carrier_id,
      driverId: e.driver_id,
      truckId: e.truck_id || undefined,
      date: e.date,
      category: e.category,
      description: e.description,
      amount: Number(e.amount),
      state: e.state,
      status: e.status,
      receiptNote: e.receipt_note || undefined,
      settlementId: e.settlement_id || undefined,
    }));

  const maintenanceOrders = db
    .prepare('SELECT * FROM maintenance_orders WHERE carrier_id = ? ORDER BY created_date DESC')
    .all(carrierId)
    .map((m: any) => ({
      id: m.id,
      workOrderNumber: m.work_order_number,
      carrierId: m.carrier_id,
      truckId: m.truck_id,
      serviceType: m.service_type,
      description: m.description,
      createdDate: m.created_date,
      scheduledDate: m.scheduled_date,
      completedDate: m.completed_date || undefined,
      odometerAtService: Number(m.odometer_at_service),
      vendorName: m.vendor_name,
      cost: Number(m.cost),
      status: m.status,
      notes: m.notes,
    }));

  const settlements = db
    .prepare('SELECT * FROM settlements WHERE carrier_id = ? ORDER BY week_ending_date DESC')
    .all(carrierId)
    .map((s: any) => ({
      id: s.id,
      carrierId: s.carrier_id,
      statementNumber: s.statement_number,
      driverId: s.driver_id,
      weekEndingDate: s.week_ending_date,
      totalMiles: Number(s.total_miles),
      grossPay: Number(s.gross_pay),
      loadCount: Number(s.load_count),
      deductions: safeJsonParse(s.deductions_json, []),
      reimbursements: safeJsonParse(s.reimbursements_json, []),
      netPay: Number(s.net_pay),
      status: s.status,
      paymentDate: s.payment_date || undefined,
    }));

  const documents = db
    .prepare('SELECT * FROM documents WHERE carrier_id = ? ORDER BY created_at DESC')
    .all(carrierId)
    .map((doc: any) => ({
      id: doc.id,
      carrierId: doc.carrier_id,
      title: doc.title,
      category: doc.category,
      issuedDate: doc.issued_date,
      expirationDate: doc.expiration_date,
      entityId: doc.entity_id,
      entityType: doc.entity_type,
      documentNumber: doc.document_number || undefined,
      fileUrl: doc.storage_path ? `/api/documents/${doc.id}/file` : undefined,
      fileName: doc.file_name || undefined,
      mimeType: doc.mime_type || undefined,
      fileSizeBytes: doc.file_size_bytes || undefined,
      verified: Boolean(doc.verified),
    }));

  const invoices = db
    .prepare('SELECT * FROM invoices WHERE carrier_id = ? ORDER BY issue_date DESC')
    .all(carrierId)
    .map((inv: any) => {
      const dueMs = new Date(inv.due_date).getTime();
      const computedAging =
        inv.status === 'PAID' || Number.isNaN(dueMs)
          ? 0
          : Math.max(0, Math.floor((Date.now() - dueMs) / 86400_000));
      return {
        id: inv.id,
        invoiceNumber: inv.invoice_number,
        carrierId: inv.carrier_id,
        loadId: inv.load_id,
        loadNumber: inv.load_number,
        brokerId: inv.broker_id,
        brokerName: inv.broker_name,
        issueDate: inv.issue_date,
        dueDate: inv.due_date,
        amount: Number(inv.amount),
        linehaulAmount: Number(inv.linehaul_amount),
        fuelSurcharge: Number(inv.fuel_surcharge),
        detentionAmount: Number(inv.detention_amount),
        lumperAmount: Number(inv.lumper_amount),
        status: inv.status,
        paidAmount: Number(inv.paid_amount ?? (inv.status === 'PAID' ? inv.amount : 0)),
        paymentDate: inv.payment_date || undefined,
        agingDays: computedAging,
        factoringScheduleId: inv.factoring_schedule_id || undefined,
        notes: inv.notes || undefined,
      };
    });

  const invoicePayments = db
    .prepare('SELECT * FROM invoice_payments WHERE carrier_id = ? ORDER BY created_at DESC')
    .all(carrierId)
    .map((p: any) => ({
      id: p.id,
      carrierId: p.carrier_id,
      invoiceId: p.invoice_id,
      amount: Number(p.amount),
      paymentMethod: p.payment_method,
      referenceNumber: p.reference_number,
      paymentDate: p.payment_date,
      notes: p.notes || '',
      recordedBy: p.recorded_by || '',
      createdAt: p.created_at,
    }));

  const factoringSchedules = db
    .prepare('SELECT * FROM factoring_schedules WHERE carrier_id = ? ORDER BY submission_date DESC')
    .all(carrierId)
    .map((f: any) => ({
      id: f.id,
      carrierId: f.carrier_id,
      scheduleNumber: f.schedule_number,
      factoringCompany: f.factoring_company,
      submissionDate: f.submission_date,
      fundedDate: f.funded_date || undefined,
      invoiceCount: Number(f.invoice_count),
      totalInvoiced: Number(f.total_invoiced),
      advanceRatePercent: Number(f.advance_rate_percent),
      advanceAmount: Number(f.advance_amount),
      reserveEscrow: Number(f.reserve_escrow),
      factoringFeePercent: Number(f.factoring_fee_percent),
      factoringFeeAmount: Number(f.factoring_fee_amount),
      netFundedAmount: Number(f.net_funded_amount),
      status: f.status,
    }));

  const insurancePolicies = db
    .prepare('SELECT * FROM insurance_policies WHERE carrier_id = ? ORDER BY expiration_date ASC')
    .all(carrierId)
    .map((p: any) => ({
      id: p.id,
      carrierId: p.carrier_id,
      policyType: p.policy_type,
      title: p.title,
      providerName: p.provider_name,
      policyNumber: p.policy_number,
      coverageLimit: Number(p.coverage_limit),
      annualPremium: Number(p.annual_premium),
      monthlyPayment: Number(p.monthly_payment),
      effectiveDate: p.effective_date,
      expirationDate: p.expiration_date,
      daysRemaining: daysBetweenToday(p.expiration_date),
      status: p.status,
      contactPhone: p.contact_phone,
    }));

  const renewals = db
    .prepare('SELECT * FROM renewals WHERE carrier_id = ? ORDER BY expiration_date ASC')
    .all(carrierId)
    .map((r: any) => {
      const rem = daysBetweenToday(r.expiration_date);
      const computedStatus = rem < 0 ? 'OVERDUE' : rem <= 30 ? 'WARNING_30' : 'CURRENT';
      return {
        id: r.id,
        carrierId: r.carrier_id,
        category: r.category,
        title: r.title,
        entityName: r.entity_name,
        entityType: r.entity_type,
        expirationDate: r.expiration_date,
        daysRemaining: rem,
        status: computedStatus,
        responsiblePerson: r.responsible_person,
        documentRef: r.document_ref || undefined,
      };
    });

  const brokers = db
    .prepare('SELECT * FROM brokers WHERE carrier_id = ? ORDER BY company_name ASC')
    .all(carrierId)
    .map((b: any) => ({
      id: b.id,
      brokerNumber: b.broker_number,
      carrierId: b.carrier_id,
      companyName: b.company_name,
      contactPerson: b.contact_person,
      phone: b.phone,
      email: b.email,
      mcNumber: b.mc_number,
      creditRating: b.credit_rating,
      daysToPay: Number(b.days_to_pay),
      creditLimit: Number(b.credit_limit),
      totalLoadsHauled: loads.filter((l) => l.brokerOrShipper === b.company_name).length,
      totalRevenue: loads
        .filter((l) => l.brokerOrShipper === b.company_name)
        .reduce((sum, l) => sum + l.rate, 0),
      internalNotes: b.internal_notes,
      isQuickPayAvailable: Boolean(b.is_quick_pay_available),
      status: b.status,
    }));

  const messages = db
    .prepare('SELECT * FROM messages WHERE carrier_id = ? ORDER BY timestamp ASC')
    .all(carrierId)
    .map((m: any) => ({
      id: m.id,
      carrierId: m.carrier_id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderRole: m.sender_role,
      recipientId: m.recipient_id,
      content: m.content,
      timestamp: m.timestamp,
      loadId: m.load_id || undefined,
      read: Boolean(m.read),
    }));

  const paymentTransactions = db
    .prepare('SELECT * FROM payment_transactions WHERE carrier_id = ? ORDER BY created_at DESC')
    .all(carrierId)
    .map((t: any) => ({
      id: t.id,
      carrierId: t.carrier_id,
      transactionId: t.transaction_id,
      stripeSessionId: t.stripe_session_id || undefined,
      amount: Number(t.amount),
      currency: t.currency,
      billingCycle: t.billing_cycle,
      planId: t.plan_id,
      status: t.status,
      paymentMethod: t.payment_method,
      description: t.description,
      createdAt: t.created_at,
    }));

  const carrierMembers = db
    .prepare('SELECT id, carrier_id, name, email, role, portal_role, email_verified, is_active, last_login FROM users WHERE carrier_id = ?')
    .all(carrierId)
    .map((u: any) => ({
      id: u.id,
      carrierId: u.carrier_id,
      name: u.name,
      email: u.email,
      role: u.role,
      portalRole: u.portal_role,
      status: u.is_active ? 'ACTIVE' : 'SUSPENDED',
      emailVerified: Boolean(u.email_verified),
      lastLogin: u.last_login || undefined,
    }));

  // Real dynamic Per-Unit P&L calculation (returns [] when 0 trucks!)
  const monthlyInsTotal = insurancePolicies.reduce((s, p) => s + p.monthlyPayment, 0);
  const perTruckIns = trucks.length > 0 ? monthlyInsTotal / trucks.length : 0;

  const perUnitProfitability = trucks.map((trk) => {
    const unitLoads = loads.filter((l) => l.assignedTruckId === trk.id && l.status !== 'CANCELLED');
    const unitRevenue = unitLoads.reduce((s, l) => s + l.rate, 0);
    const loadedMiles = unitLoads.reduce((s, l) => s + l.miles, 0);
    const unitFuel = fuelRecords.filter((f) => f.truckId === trk.id).reduce((s, f) => s + f.totalCost, 0);
    const unitMaint = maintenanceOrders.filter((m) => m.truckId === trk.id).reduce((s, m) => s + m.cost, 0);
    const assignedDriver = drivers.find((d) => d.id === trk.assignedDriverId);
    const unitDriverPay = settlements
      .filter((st) => st.driverId === trk.assignedDriverId)
      .reduce((s, st) => s + st.grossPay, 0);
    const unitFactoringFee = factoringSchedules.length > 0 && loads.length > 0
      ? (factoringSchedules.reduce((s, f) => s + f.factoringFeeAmount, 0) * unitLoads.length) / loads.length
      : 0;

    const totalCost = unitFuel + unitMaint + unitDriverPay + perTruckIns + unitFactoringFee;
    const netProfit = unitRevenue - totalCost;
    const margin = unitRevenue > 0 ? (netProfit / unitRevenue) * 100 : 0;
    const rpm = loadedMiles > 0 ? unitRevenue / loadedMiles : 0;

    return {
      truckId: trk.id,
      unitNumber: trk.unitNumber,
      makeModel: `${trk.year} ${trk.make} ${trk.model}`,
      assignedDriver: assignedDriver?.name || 'Unassigned',
      grossRevenue: Number(unitRevenue.toFixed(2)),
      loadedMiles,
      emptyMiles: 0,
      totalMiles: loadedMiles,
      rpm: Number(rpm.toFixed(2)),
      fuelCost: Number(unitFuel.toFixed(2)),
      maintenanceCost: Number(unitMaint.toFixed(2)),
      driverPay: Number(unitDriverPay.toFixed(2)),
      insuranceAllocation: Number(perTruckIns.toFixed(2)),
      factoringFee: Number(unitFactoringFee.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
      profitMarginPercent: Number(margin.toFixed(1)),
    };
  });

  // Real dynamic top-level metrics (0.00 / 0 when empty!)
  const grossRevenue = loads.filter((l) => l.status !== 'CANCELLED').reduce((s, l) => s + l.rate, 0);
  const fuelExpense = fuelRecords.reduce((s, f) => s + f.totalCost, 0);
  const maintenanceExpense = maintenanceOrders.reduce((s, m) => s + m.cost, 0);
  const driverPayroll = settlements.reduce((s, st) => s + st.grossPay, 0);
  const otherExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const factoringFees = factoringSchedules.reduce((s, f) => s + f.factoringFeeAmount, 0);
  const netProfit = grossRevenue - (fuelExpense + maintenanceExpense + driverPayroll + otherExpenses + factoringFees + monthlyInsTotal);
  const totalMiles = loads.filter((l) => l.status !== 'CANCELLED').reduce((s, l) => s + l.miles, 0);
  const activeRollingTrucks = trucks.filter((t) =>
    loads.some((l) => l.assignedTruckId === t.id && (l.status === 'IN_TRANSIT' || l.status === 'DISPATCHED' || l.status === 'LOADED'))
  ).length;

  const metrics = {
    grossRevenue: Number(grossRevenue.toFixed(2)),
    fuelExpense: Number(fuelExpense.toFixed(2)),
    maintenanceExpense: Number(maintenanceExpense.toFixed(2)),
    driverPayroll: Number(driverPayroll.toFixed(2)),
    otherExpenses: Number(otherExpenses.toFixed(2)),
    factoringFees: Number(factoringFees.toFixed(2)),
    insuranceMonthly: Number(monthlyInsTotal.toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
    profitMarginPercent: grossRevenue > 0 ? Number(((netProfit / grossRevenue) * 100).toFixed(1)) : 0,
    totalMiles,
    averageRpm: totalMiles > 0 ? Number((grossRevenue / totalMiles).toFixed(2)) : 0,
    fleetUtilizationPercent: trucks.length > 0 ? Number(((activeRollingTrucks / trucks.length) * 100).toFixed(1)) : 0,
    outstandingAR: Number(
      invoices
        .filter((i) => i.status !== 'PAID')
        .reduce((s, i) => s + Math.max(0, i.amount - Number(i.paidAmount || 0)), 0)
        .toFixed(2)
    ),
    totalFuelGallons: Number(fuelRecords.reduce((s, f) => s + f.gallons, 0).toFixed(2)),
  };

  // Real dynamic Dispatcher Commission aggregation from loads with dispatcher assignment or dispatchNumber
  const commissionBuckets = new Map<
    string,
    { dispatcherId: string; dispatcherName: string; loadCount: number; grossRevenue: number; totalCommission: number }
  >();
  for (const ld of loads) {
    if (ld.status === 'CANCELLED') continue;
    if (!ld.dispatcherId && !ld.dispatcherName && !ld.dispatchNumber) continue;
    const dKey = ld.dispatcherId || ld.dispatcherName || 'central-dispatch';
    const dName = ld.dispatcherName || 'Central Dispatch';
    const pct = Number(ld.commissionRatePercent ?? 8);
    const rev = Number(ld.rate || 0);
    const comm = (rev * pct) / 100;
    const prev = commissionBuckets.get(dKey) || {
      dispatcherId: ld.dispatcherId || dKey,
      dispatcherName: dName,
      loadCount: 0,
      grossRevenue: 0,
      totalCommission: 0,
    };
    prev.loadCount += 1;
    prev.grossRevenue += rev;
    prev.totalCommission += comm;
    commissionBuckets.set(dKey, prev);
  }
  const dispatcherCommissions = Array.from(commissionBuckets.values()).map((c) => ({
    id: `comm-${c.dispatcherId}`,
    dispatcherId: c.dispatcherId,
    dispatcherName: c.dispatcherName,
    periodEnding: new Date().toISOString().split('T')[0],
    loadCount: c.loadCount,
    grossRevenue: Number(c.grossRevenue.toFixed(2)),
    commissionRatePercent:
      c.grossRevenue > 0 ? Number(((c.totalCommission / c.grossRevenue) * 100).toFixed(2)) : 8,
    totalCommission: Number(c.totalCommission.toFixed(2)),
    status: 'PENDING' as const,
  }));

  const plans = db.prepare('SELECT * FROM subscription_plans WHERE is_active = 1').all().map((p: any) => ({
    id: p.id,
    name: p.name,
    monthlyPrice: Number(p.monthly_price),
    annualPrice: Number(p.annual_price),
    maxDrivers: Number(p.max_drivers),
    maxTrucks: Number(p.max_trucks),
    trailerLimit: Number(p.trailer_limit),
    employeeLimit: Number(p.employee_limit),
    storageLimitGb: Number(p.storage_limit_gb),
    gpsAccess: Boolean(p.gps_access),
    trialPeriodDays: Number(p.trial_period_days),
    customPricing: Boolean(p.custom_pricing),
    includedFeatures: safeJsonParse<string[]>(p.included_features_json, []),
    description: p.description,
    isPopular: Boolean(p.is_popular),
    isActive: Boolean(p.is_active ?? 1),
  }));

  const quickbooksLogs = db
    .prepare('SELECT id, sync_date, category, record_count, status, details FROM quickbooks_sync_logs WHERE carrier_id = ? ORDER BY sync_date DESC LIMIT 50')
    .all(carrierId)
    .map((q: any) => ({
      id: q.id,
      syncDate: q.sync_date,
      category: q.category,
      recordCount: Number(q.record_count),
      status: q.status,
      details: q.details,
    }));

  const cmsRow = db.prepare('SELECT value_json FROM cms_config WHERE key = ?').get('platform') as
    | { value_json: string }
    | undefined;

  return {
    activeCarrier,
    drivers,
    trucks,
    trailers,
    loads,
    hosLogs,
    driverClocks,
    inspections,
    fuelRecords,
    expenses,
    maintenanceOrders,
    settlements,
    documents,
    invoices,
    invoicePayments,
    factoringSchedules,
    insurancePolicies,
    renewals,
    brokers,
    messages,
    paymentTransactions,
    carrierMembers,
    quickbooksLogs,
    perUnitProfitability,
    dispatcherCommissions,
    metrics,
    subscriptionPlans: plans,
    cmsConfig: cmsRow ? safeJsonParse(cmsRow.value_json, {}) : {},
    billingStatus: getBillingConfigStatus(),
  };
}

operationsRouter.get('/workspace/bootstrap', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) {
    res.json({ carrier: null, empty: true });
    return;
  }
  const state = buildCarrierWorkspaceState(carrierId, req.authUser?.email);
  if (!state) {
    res.status(404).json({ error: 'Carrier workspace not found.' });
    return;
  }
  res.json(state);
});

// DRIVERS
operationsRouter.post('/drivers', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const carrier = db.prepare('SELECT plan_id FROM carriers WHERE id = ?').get(carrierId) as { plan_id: string } | undefined;
  if (!carrier) return void res.status(404).json({ error: 'Carrier workspace not found.' });
  const plan = db.prepare('SELECT max_drivers FROM subscription_plans WHERE id = ?').get(carrier.plan_id) as
    | { max_drivers: number }
    | undefined;
  const currentCount = (db.prepare('SELECT COUNT(*) AS c FROM drivers WHERE carrier_id = ?').get(carrierId) as { c: number }).c;
  if (plan && plan.max_drivers < 999 && currentCount >= plan.max_drivers) {
    res.status(403).json({
      error: `Driver limit reached (${plan.max_drivers} on ${carrier.plan_id} plan). Upgrade plan to add more drivers.`,
    });
    return;
  }

  const body = req.body as Record<string, any>;
  if (!body.name?.trim()) return void res.status(400).json({ error: 'Driver name is required.' });

  const id = 'drv-' + crypto.randomUUID();
  const driverNumber = nextSequenceId(carrierId, 'HP-DRV');
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO drivers (
      id, carrier_id, driver_number, name, email, phone, cdl_number, cdl_state, cdl_class,
      endorsements_json, restrictions_json, med_card_expiry, cdl_expiry, experience_years,
      assigned_truck_id, current_duty_status, status_since, home_terminal, preferred_region,
      role, emergency_contact_json, pay_type, pay_rate, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    driverNumber,
    body.name.trim(),
    String(body.email || '').trim(),
    String(body.phone || '').trim(),
    String(body.cdlNumber || '').trim(),
    String(body.cdlState || '').trim().toUpperCase(),
    String(body.cdlClass || 'A'),
    JSON.stringify(body.endorsements || []),
    JSON.stringify(body.restrictions || []),
    String(body.medCardExpiry || ''),
    String(body.cdlExpiry || ''),
    Number(body.experienceYears || 0),
    body.assignedTruckId || null,
    body.currentDutyStatus || 'OFF_DUTY',
    nowIso,
    String(body.homeTerminal || ''),
    String(body.preferredRegion || ''),
    body.role || 'COMPANY_DRIVER',
    JSON.stringify(body.emergencyContact || { name: '', relationship: '', phone: '' }),
    body.payType || 'PER_MILE',
    Number(body.payRate || 0),
    nowIso
  );

  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'DRIVER_CREATED',
    resourceType: 'DRIVER',
    resourceId: driverNumber,
  });

  res.status(201).json({ id, driverNumber });
});

operationsRouter.put('/drivers/:id', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const body = req.body as Record<string, any>;
  const result = db
    .prepare(`
      UPDATE drivers SET name = ?, email = ?, phone = ?, cdl_number = ?, cdl_state = ?, cdl_class = ?,
      med_card_expiry = ?, cdl_expiry = ?, assigned_truck_id = ?, current_duty_status = ?, pay_type = ?, pay_rate = ?
      WHERE id = ? AND carrier_id = ?
    `)
    .run(
      body.name || '',
      body.email || '',
      body.phone || '',
      body.cdlNumber || '',
      body.cdlState || '',
      body.cdlClass || 'A',
      body.medCardExpiry || '',
      body.cdlExpiry || '',
      body.assignedTruckId || null,
      body.currentDutyStatus || 'OFF_DUTY',
      body.payType || 'PER_MILE',
      Number(body.payRate || 0),
      req.params.id,
      carrierId
    );
  if (result.changes === 0) return void res.status(404).json({ error: 'Driver not found.' });
  res.json({ ok: true });
});

// TRUCKS (with EquipmentType including BOX_TRUCK + configurable boxLengthFeet & plan limits)
operationsRouter.post('/trucks', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const carrier = db.prepare('SELECT plan_id FROM carriers WHERE id = ?').get(carrierId) as { plan_id: string } | undefined;
  if (!carrier) return void res.status(404).json({ error: 'Carrier workspace not found.' });
  const plan = db.prepare('SELECT max_trucks FROM subscription_plans WHERE id = ?').get(carrier.plan_id) as
    | { max_trucks: number }
    | undefined;
  const currentCount = (db.prepare('SELECT COUNT(*) AS c FROM trucks WHERE carrier_id = ?').get(carrierId) as { c: number }).c;
  if (plan && plan.max_trucks < 999 && currentCount >= plan.max_trucks) {
    res.status(403).json({
      error: `Power unit limit reached (${plan.max_trucks} trucks on ${carrier.plan_id} plan). Upgrade plan to enroll more units.`,
    });
    return;
  }

  const body = req.body as Record<string, any>;
  const unitNumber = String(body.unitNumber || '').trim() || nextSequenceId(carrierId, 'HP-TRK');
  const id = 'trk-' + crypto.randomUUID();
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO trucks (
      id, carrier_id, unit_number, vin, make, model, year, license_plate, state,
      odometer, engine_hours, status, equipment_type, box_length_feet,
      assigned_driver_id, last_inspection_date, fuel_type, gps_connected,
      registration_expiry, insurance_policy_ref,
      specs_json, current_location_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, ?)
  `).run(
    id,
    carrierId,
    unitNumber,
    String(body.vin || '').trim().toUpperCase(),
    String(body.make || 'Freightliner'),
    String(body.model || 'M2 106'),
    Number(body.year || new Date().getFullYear()),
    String(body.licensePlate || '').trim().toUpperCase(),
    String(body.state || '').trim().toUpperCase(),
    Number(body.odometer || 0),
    Number(body.engineHours || 0),
    body.status || 'ACTIVE',
    body.equipmentType || '53_DRY_VAN',
    body.boxLengthFeet ? Number(body.boxLengthFeet) : null,
    body.assignedDriverId || null,
    body.lastInspectionDate || nowIso.split('T')[0],
    body.fuelType || 'DIESEL',
    String(body.registrationExpiry || '').trim(),
    String(body.insurancePolicyRef || '').trim(),
    JSON.stringify(
      body.specs || {
        heightFeet: 13,
        heightInches: 6,
        widthInches: 102,
        lengthFeet: body.boxLengthFeet ? Number(body.boxLengthFeet) : 72,
        grossWeightLbs: body.equipmentType === 'BOX_TRUCK' ? 26000 : 80000,
        axles: body.equipmentType === 'BOX_TRUCK' ? 2 : 5,
        hazmatCertified: false,
      }
    ),
    nowIso
  );

  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'TRUCK_ENROLLED',
    resourceType: 'TRUCK',
    resourceId: unitNumber,
    details: `${body.make || ''} ${body.model || ''} (${body.equipmentType || '53_DRY_VAN'})`,
  });

  let billingSyncPending = false;
  try {
    await syncPerTruckSubscriptionQuantity(carrierId);
  } catch (error) {
    billingSyncPending = true;
    console.error('HaulPilot Stripe truck quantity sync failed:', error);
  }

  res.status(201).json({
    id,
    unitNumber,
    ...(billingSyncPending ? { billingSyncPending: true, message: 'Truck saved, but subscription quantity sync failed. Contact support before the next renewal.' } : {}),
  });
});

operationsRouter.put('/trucks/:id', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const body = req.body as Record<string, any>;

  const currentTruck = db.prepare(
    'SELECT id, status FROM trucks WHERE id = ? AND carrier_id = ?'
  ).get(req.params.id, carrierId) as { id: string; status: string } | undefined;

  if (!currentTruck) return void res.status(404).json({ error: 'Truck not found.' });

  const requestedStatus = String(body.status || currentTruck.status || 'ACTIVE').toUpperCase();
  const isDeactivating = String(currentTruck.status).toUpperCase() === 'ACTIVE' && requestedStatus !== 'ACTIVE';

  if (isDeactivating) {
    const carrier = db.prepare(
      'SELECT subscription_status FROM carriers WHERE id = ?'
    ).get(carrierId) as { subscription_status: string } | undefined;

    const activeTruckCount = Number((db.prepare(
      "SELECT COUNT(*) AS count FROM trucks WHERE carrier_id = ? AND UPPER(status) = 'ACTIVE'"
    ).get(carrierId) as { count: number }).count || 0);

    if (
      ['ACTIVE', 'PAST_DUE', 'GRACE_PERIOD'].includes(String(carrier?.subscription_status || '').toUpperCase()) &&
      activeTruckCount <= 1
    ) {
      return void res.status(409).json({
        error: 'Your subscription has one active truck remaining. Cancel your subscription before deactivating this truck.'
      });
    }
  }

  const existing = db
    .prepare('SELECT specs_json, registration_expiry, insurance_policy_ref FROM trucks WHERE id = ? AND carrier_id = ?')
    .get(req.params.id, carrierId) as
    | { specs_json: string; registration_expiry: string; insurance_policy_ref: string }
    | undefined;
  if (!existing) return void res.status(404).json({ error: 'Truck not found.' });
  const result = db
    .prepare(`
      UPDATE trucks SET unit_number = ?, vin = ?, make = ?, model = ?, year = ?, license_plate = ?, state = ?,
      odometer = ?, status = ?, equipment_type = ?, box_length_feet = ?, assigned_driver_id = ?,
      registration_expiry = ?, insurance_policy_ref = ?, specs_json = ?
      WHERE id = ? AND carrier_id = ?
    `)
    .run(
      body.unitNumber,
      body.vin || '',
      body.make || '',
      body.model || '',
      Number(body.year || 2024),
      body.licensePlate || '',
      body.state || '',
      Number(body.odometer || 0),
      body.status || 'ACTIVE',
      body.equipmentType || '53_DRY_VAN',
      body.boxLengthFeet ? Number(body.boxLengthFeet) : null,
      body.assignedDriverId || null,
      body.registrationExpiry !== undefined ? String(body.registrationExpiry) : existing.registration_expiry || '',
      body.insurancePolicyRef !== undefined ? String(body.insurancePolicyRef) : existing.insurance_policy_ref || '',
      body.specs ? JSON.stringify(body.specs) : existing.specs_json,
      req.params.id,
      carrierId
    );
  if (result.changes === 0) return void res.status(404).json({ error: 'Truck not found.' });

  let billingSyncPending = false;
  if (String(currentTruck.status).toUpperCase() !== requestedStatus &&
      (String(currentTruck.status).toUpperCase() === 'ACTIVE' || requestedStatus === 'ACTIVE')) {
    try {
      await syncPerTruckSubscriptionQuantity(carrierId);
    } catch (error) {
      billingSyncPending = true;
      console.error('HaulPilot Stripe truck quantity sync failed:', error);
    }
  }

  res.json({
    ok: true,
    ...(billingSyncPending ? { billingSyncPending: true, message: 'Truck saved, but subscription quantity sync failed. Contact support before the next renewal.' } : {}),
  });
});

operationsRouter.delete('/trucks/:id', requireRoles('OWNER', 'SUPER_ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const truck = db.prepare(
    'SELECT id, status FROM trucks WHERE id = ? AND carrier_id = ?'
  ).get(req.params.id, carrierId) as { id: string; status: string } | undefined;

  if (!truck) return void res.status(404).json({ error: 'Truck not found.' });

  if (String(truck.status).toUpperCase() === 'ACTIVE') {
    const carrier = db.prepare(
      'SELECT subscription_status FROM carriers WHERE id = ?'
    ).get(carrierId) as { subscription_status: string } | undefined;

    const activeTruckCount = Number((db.prepare(
      "SELECT COUNT(*) AS count FROM trucks WHERE carrier_id = ? AND UPPER(status) = 'ACTIVE'"
    ).get(carrierId) as { count: number }).count || 0);

    if (
      ['ACTIVE', 'PAST_DUE', 'GRACE_PERIOD'].includes(String(carrier?.subscription_status || '').toUpperCase()) &&
      activeTruckCount <= 1
    ) {
      return void res.status(409).json({
        error: 'Your subscription has one active truck remaining. Cancel your subscription before deleting this truck.'
      });
    }
  }

  const result = db.prepare('DELETE FROM trucks WHERE id = ? AND carrier_id = ?').run(req.params.id, carrierId);
  if (result.changes === 0) return void res.status(404).json({ error: 'Truck not found.' });
  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'TRUCK_RETIRED',
    resourceType: 'TRUCK',
    resourceId: req.params.id,
  });
  let billingSyncPending = false;
  if (String(truck.status).toUpperCase() === 'ACTIVE') {
    try {
      await syncPerTruckSubscriptionQuantity(carrierId);
    } catch (error) {
      billingSyncPending = true;
      console.error('HaulPilot Stripe truck quantity sync failed:', error);
    }
  }

  res.json({
    ok: true,
    ...(billingSyncPending ? { billingSyncPending: true, message: 'Truck deleted, but subscription quantity sync failed. Contact support before the next renewal.' } : {}),
  });
});

// REAL GPS PING (updates truck coordinates only from real browser/device geolocation)
function resolveGpsTargetTruck(
  carrierId: string,
  authUser: AuthenticatedRequest['authUser'],
  requestedTruckId?: string
): { truck?: { id: string; unit_number: string }; errorStatus?: number; errorMessage?: string } {
  const isDriverRole = String(authUser?.role || '').toUpperCase() === 'DRIVER';
  const driverRow = authUser?.email
    ? (db
        .prepare('SELECT id, assigned_truck_id FROM drivers WHERE carrier_id = ? AND LOWER(email) = LOWER(?) LIMIT 1')
        .get(carrierId, authUser.email) as { id: string; assigned_truck_id: string | null } | undefined)
    : undefined;

  if (isDriverRole && !driverRow) {
    return { errorStatus: 403, errorMessage: 'Driver profile not found. GPS update denied.' };
  } if (requestedTruckId) {
    const requestedTruck = db
      .prepare('SELECT id, unit_number, assigned_driver_id FROM trucks WHERE id = ? AND carrier_id = ?')
      .get(requestedTruckId, carrierId) as
      | { id: string; unit_number: string; assigned_driver_id: string | null }
      | undefined;
    if (!requestedTruck) {
      return { errorStatus: 404, errorMessage: 'Specified truck unit was not found in this carrier workspace.' };
    }
    if (isDriverRole && driverRow) {
      const assignedToThisDriver =
        driverRow.assigned_truck_id === requestedTruck.id || requestedTruck.assigned_driver_id === driverRow.id;
      if (!assignedToThisDriver) {
        return {
          errorStatus: 403,
          errorMessage: 'Drivers can only update GPS telemetry for their own assigned truck.',
        };
      }
    }
    return { truck: { id: requestedTruck.id, unit_number: requestedTruck.unit_number } };
  }

  if (driverRow?.assigned_truck_id) {
    const t = db
      .prepare('SELECT id, unit_number FROM trucks WHERE id = ? AND carrier_id = ?')
      .get(driverRow.assigned_truck_id, carrierId) as { id: string; unit_number: string } | undefined;
    if (t) return { truck: t };
  }

  if (driverRow?.id) {
    const t = db
      .prepare('SELECT id, unit_number FROM trucks WHERE carrier_id = ? AND assigned_driver_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(carrierId, driverRow.id) as { id: string; unit_number: string } | undefined;
    if (t) return { truck: t };
  }

  if (isDriverRole) {
    return {};
  }

  const fallbackTruck = db
    .prepare('SELECT id, unit_number FROM trucks WHERE carrier_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(carrierId) as { id: string; unit_number: string } | undefined;
  return { truck: fallbackTruck };
}

operationsRouter.post('/gps/ping', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { truckId, lat, lng, speedMph, accuracyMeters, heading, city, state, disconnected } = req.body as {
    truckId?: string;
    lat?: number;
    lng?: number;
    speedMph?: number;
    accuracyMeters?: number;
    heading?: number;
    city?: string;
    state?: string;
    disconnected?: boolean;
  };

  const resolved = resolveGpsTargetTruck(carrierId, req.authUser, truckId);
  if (resolved.errorStatus) {
    res.status(resolved.errorStatus).json({ error: resolved.errorMessage || 'Unable to resolve target truck.' });
    return;
  }

  if (disconnected) {
    if (resolved.truck) {
      db.prepare('UPDATE trucks SET gps_connected = 0 WHERE id = ? AND carrier_id = ?').run(
        resolved.truck.id,
        carrierId
      );
      res.json({ ok: true, connected: false, truckId: resolved.truck.id });
    } else {
      res.json({ ok: true, connected: false, truckId: null });
    }
    return;
  }

  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ error: 'Valid numeric latitude (-90..90) and longitude (-180..180) are required for GPS ping.' });
    return;
  }

  if (!resolved.truck) {
    res.json({
      ok: true,
      recorded: false,
      message:
        req.authUser?.role === 'DRIVER'
          ? 'No truck unit is assigned to your driver profile yet.'
          : 'No truck enrolled in workspace yet.',
    });
    return;
  }

  const sanitizedSpeed =
    typeof speedMph === 'number' && Number.isFinite(speedMph) ? Math.min(150, Math.max(0, Math.round(speedMph))) : 0;
  const sanitizedAccuracy =
    typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters)
      ? Math.max(0, Math.round(accuracyMeters))
      : undefined;
  const sanitizedHeading =
    typeof heading === 'number' && Number.isFinite(heading) && heading >= 0 && heading <= 360
      ? Math.round(heading)
      : undefined;

  const loc = {
    lat,
    lng,
    city: String(city || '').trim() || 'Live GPS Fix',
    state: String(state || '').trim() || 'US',
    speedMph: sanitizedSpeed,
    ...(sanitizedAccuracy !== undefined ? { accuracyMeters: sanitizedAccuracy } : {}),
    ...(sanitizedHeading !== undefined ? { heading: sanitizedHeading } : {}),
    lastUpdated: new Date().toISOString(),
  };

  db.prepare('UPDATE trucks SET gps_connected = 1, current_location_json = ? WHERE id = ? AND carrier_id = ?').run(
    JSON.stringify(loc),
    resolved.truck.id,
    carrierId
  );

  db.prepare(`
    INSERT INTO gps_history (id, carrier_id, truck_id, lat, lng, speed_mph, accuracy_meters, city, state, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'gps-' + crypto.randomUUID(),
    carrierId,
    resolved.truck.id,
    loc.lat,
    loc.lng,
    loc.speedMph,
    loc.accuracyMeters ?? null,
    loc.city,
    loc.state,
    loc.lastUpdated
  );

  res.json({ ok: true, recorded: true, truckId: resolved.truck.id, unitNumber: resolved.truck.unit_number, location: loc });
});

operationsRouter.get('/gps/fleet', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const rows = db
    .prepare(
      'SELECT id, unit_number, status, assigned_driver_id, gps_connected, current_location_json FROM trucks WHERE carrier_id = ? ORDER BY created_at DESC'
    )
    .all(carrierId) as Array<Record<string, any>>;

  const trucks = rows.map((t) => ({
    id: t.id,
    unitNumber: t.unit_number,
    status: t.status,
    assignedDriverId: t.assigned_driver_id || undefined,
    gpsConnected: Boolean(t.gps_connected),
    currentLocation: t.current_location_json ? safeJsonParse(t.current_location_json, null) : null,
  }));

  res.json({ trucks, fetchedAt: new Date().toISOString() });
});

operationsRouter.get('/gps/history/:truckId', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const truck = db.prepare('SELECT id, unit_number FROM trucks WHERE id = ? AND carrier_id = ?').get(req.params.truckId, carrierId) as
    | { id: string; unit_number: string }
    | undefined;
  if (!truck) return void res.status(404).json({ error: 'Truck not found.' });

  const limit = Math.min(500, Math.max(10, Number(req.query.limit || 200)));
  const rows = db
    .prepare(
      'SELECT id, truck_id, lat, lng, speed_mph, accuracy_meters, city, state, recorded_at FROM gps_history WHERE carrier_id = ? AND truck_id = ? ORDER BY recorded_at DESC LIMIT ?'
    )
    .all(carrierId, req.params.truckId, limit) as any[];

  const points = rows
    .reverse()
    .map((r) => ({
      id: r.id,
      truckId: r.truck_id,
      lat: Number(r.lat),
      lng: Number(r.lng),
      speedMph: Number(r.speed_mph),
      accuracyMeters: r.accuracy_meters !== null ? Number(r.accuracy_meters) : undefined,
      city: r.city || '',
      state: r.state || '',
      recordedAt: r.recorded_at,
    }));

  res.json({ truckId: truck.id, unitNumber: truck.unit_number, points });
});

// TRAILERS
operationsRouter.post('/trailers', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const carrier = db.prepare('SELECT plan_id FROM carriers WHERE id = ?').get(carrierId) as { plan_id: string } | undefined;
  if (!carrier) return void res.status(404).json({ error: 'Carrier workspace not found.' });
  const plan = db.prepare('SELECT trailer_limit FROM subscription_plans WHERE id = ?').get(carrier.plan_id) as
    | { trailer_limit: number }
    | undefined;
  const currentCount = (db.prepare('SELECT COUNT(*) AS c FROM trailers WHERE carrier_id = ?').get(carrierId) as { c: number }).c;
  if (plan && plan.trailer_limit < 999 && currentCount >= plan.trailer_limit) {
    res.status(403).json({
      error: `Trailer limit reached (${plan.trailer_limit} trailers on ${carrier.plan_id} plan). Upgrade plan to add more trailers.`,
    });
    return;
  }

  const body = req.body as Record<string, any>;
  const id = 'trl-' + crypto.randomUUID();
  const unitNumber = String(body.unitNumber || '').trim() || nextSequenceId(carrierId, 'HP-TRL');
  db.prepare(`
    INSERT INTO trailers (id, carrier_id, unit_number, type, length_feet, box_length_feet, make, year, license_plate, state, status, assigned_truck_id, current_location, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    unitNumber,
    body.type || '53_DRY_VAN',
    Number(body.lengthFeet || 53),
    body.boxLengthFeet ? Number(body.boxLengthFeet) : null,
    body.make || 'Wabash',
    Number(body.year || new Date().getFullYear()),
    body.licensePlate || '',
    body.state || '',
    body.status || 'EMPTY',
    body.assignedTruckId || null,
    body.currentLocation || 'Home Yard',
    new Date().toISOString()
  );
  res.status(201).json({ id, unitNumber });
});

operationsRouter.put('/trailers/:id', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const existing = db.prepare('SELECT id, unit_number FROM trailers WHERE id = ? AND carrier_id = ?').get(req.params.id, carrierId) as
    | { id: string; unit_number: string }
    | undefined;
  if (!existing) return void res.status(404).json({ error: 'Trailer not found.' });

  db.prepare(`
    UPDATE trailers SET unit_number = ?, type = ?, length_feet = ?, box_length_feet = ?, make = ?, year = ?,
    license_plate = ?, state = ?, status = ?, assigned_truck_id = ?, current_location = ?
    WHERE id = ? AND carrier_id = ?
  `).run(
    String(b.unitNumber || existing.unit_number).trim(),
    b.type || '53_DRY_VAN',
    Number(b.lengthFeet || 53),
    b.boxLengthFeet ? Number(b.boxLengthFeet) : null,
    b.make || '',
    Number(b.year || 2024),
    String(b.licensePlate || '').trim().toUpperCase(),
    String(b.state || '').trim().toUpperCase(),
    b.status || 'EMPTY',
    b.assignedTruckId || null,
    b.currentLocation || 'Home Yard',
    req.params.id,
    carrierId
  );
  res.json({ ok: true });
});

operationsRouter.delete('/trailers/:id', requireRoles('OWNER', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const result = db.prepare('DELETE FROM trailers WHERE id = ? AND carrier_id = ?').run(req.params.id, carrierId);
  if (result.changes === 0) return void res.status(404).json({ error: 'Trailer not found.' });
  res.json({ ok: true });
});

// LOADS (atomic HP-LD-0001 and HP-DSP-0001)
operationsRouter.post('/loads', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const body = req.body as Record<string, any>;

  // LOAD_CREATE_SECURITY_VALIDATION
  if (typeof body.brokerOrShipper !== 'string' || !body.brokerOrShipper.trim()) {
    return void res.status(400).json({ error: 'Broker or Shipper name is required.' });
  }

  const validInitialStatuses = new Set(['AVAILABLE', 'DRAFT', 'ASSIGNED', 'DISPATCHED']);
  const initialStatus = body.assignedDriverId
    ? 'DISPATCHED'
    : (body.status === undefined ? 'AVAILABLE' : body.status);

  if (typeof initialStatus !== 'string' || !validInitialStatuses.has(initialStatus)) {
    return void res.status(400).json({ error: 'Invalid initial load status.' });
  }

  const assignedDriverId = body.assignedDriverId || null;
  const assignedTruckId = body.assignedTruckId || null;
  const assignedTrailerId = body.assignedTrailerId || null;

  if (assignedDriverId) {
    const driverExists = db
      .prepare('SELECT id FROM drivers WHERE id = ? AND carrier_id = ?')
      .get(assignedDriverId, carrierId);
    if (!driverExists) {
      return void res.status(400).json({ error: 'Driver does not belong to this carrier.' });
    }
  }

  if (assignedTruckId) {
    const truckExists = db
      .prepare('SELECT id FROM trucks WHERE id = ? AND carrier_id = ?')
      .get(assignedTruckId, carrierId);
    if (!truckExists) {
      return void res.status(400).json({ error: 'Truck does not belong to this carrier.' });
    }
  }

  if (assignedTrailerId) {
    const trailerExists = db
      .prepare('SELECT id FROM trailers WHERE id = ? AND carrier_id = ?')
      .get(assignedTrailerId, carrierId);
    if (!trailerExists) {
      return void res.status(400).json({ error: 'Trailer does not belong to this carrier.' });
    }
  }

  // Conflict check if truck or driver assigned on create
  if (body.assignedDriverId) {
    const busy = db
      .prepare(
        "SELECT load_number FROM loads WHERE carrier_id = ? AND assigned_driver_id = ? AND status IN ('DISPATCHED','AT_PICKUP','LOADED','IN_TRANSIT','AT_DELIVERY')"
      )
      .get(carrierId, body.assignedDriverId) as { load_number: string } | undefined;
    if (busy) {
      res.status(409).json({ error: `Driver is already dispatched on active load ${busy.load_number}.` });
      return;
    }
  }

  const id = 'load-' + crypto.randomUUID();
  const loadNumber = nextSequenceId(carrierId, 'HP-LD');
  const dispatchNumber = body.assignedDriverId ? nextSequenceId(carrierId, 'HP-DSP') : null;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO loads (
      id, carrier_id, load_number, dispatch_number, broker_or_shipper, broker_phone,
      rate, miles, commodity, weight_lbs, equipment_type, box_length_feet, status,
      assigned_driver_id, assigned_truck_id, assigned_trailer_id, stops_json,
      reference_numbers_json, special_instructions, documents_json,
      route_distance_meters, route_duration_sec, route_polyline,
      dispatcher_id, dispatcher_name, commission_rate_percent, archived, updated_at, created_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id,
    carrierId,
    loadNumber,
    dispatchNumber,
    body.brokerOrShipper.trim(),
    String(body.brokerPhone || ''),
    Number(body.rate || 0),
    Number(body.miles || 0),
    String(body.commodity || 'General Freight'),
    Number(body.weightLbs || 0),
    body.equipmentType || '53_DRY_VAN',
    body.boxLengthFeet ? Number(body.boxLengthFeet) : null,
    initialStatus,
    assignedDriverId,
    assignedTruckId,
    assignedTrailerId,
    JSON.stringify(body.stops || []),
    JSON.stringify(body.referenceNumbers || {}),
    String(body.specialInstructions || ''),
    JSON.stringify(body.documents || {}),
    body.routeDistanceMeters ? Number(body.routeDistanceMeters) : null,
    body.routeDurationSec ? Number(body.routeDurationSec) : null,
    body.routePolyline || null,
    body.dispatcherId || null,
    body.dispatcherName || null,
    body.commissionRatePercent !== undefined ? Number(body.commissionRatePercent) : 8,
    nowIso,
    nowIso
  );

  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'LOAD_CREATED',
    resourceType: 'LOAD',
    resourceId: loadNumber,
  });

  res.status(201).json({ id, loadNumber, dispatchNumber });
});

operationsRouter.patch('/loads/:id/status', (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser;
  if (!user) return void res.status(401).json({ error: 'Authentication required.' });

  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const requestedStatus = (req.body as { status?: unknown } | undefined)?.status;
  const validStatuses = new Set([
    'DRAFT', 'AVAILABLE', 'ASSIGNED', 'DISPATCHED', 'AT_PICKUP',
    'LOADED', 'IN_TRANSIT', 'AT_DELIVERY', 'DELIVERED',
    'DOCS_PENDING', 'COMPLETED', 'CANCELLED',
  ]);

  if (typeof requestedStatus !== 'string' || !validStatuses.has(requestedStatus)) {
    return void res.status(400).json({ error: 'Invalid load status.' });
  }

  const load = db
    .prepare('SELECT id, status, assigned_driver_id FROM loads WHERE id = ? AND carrier_id = ?')
    .get(req.params.id, carrierId) as
    | { id: string; status: string; assigned_driver_id: string | null }
    | undefined;

  if (!load) return void res.status(404).json({ error: 'Load not found.' });

  let result;

  if (user.role === 'DRIVER') {
    const driver = db
      .prepare('SELECT id FROM drivers WHERE carrier_id = ? AND LOWER(email) = LOWER(?) LIMIT 1')
      .get(carrierId, user.email) as { id: string } | undefined;

    if (!driver || load.assigned_driver_id !== driver.id) {
      return void res.status(403).json({ error: 'You can only update your own assigned load.' });
    }

    const nextStatus: Record<string, string> = {
      DRAFT: 'DISPATCHED',
      AVAILABLE: 'DISPATCHED',
      ASSIGNED: 'DISPATCHED',
      DISPATCHED: 'AT_PICKUP',
      AT_PICKUP: 'LOADED',
      LOADED: 'IN_TRANSIT',
      IN_TRANSIT: 'AT_DELIVERY',
      AT_DELIVERY: 'DELIVERED',
      DELIVERED: 'DOCS_PENDING',
      DOCS_PENDING: 'COMPLETED',
    };

    if (nextStatus[load.status] !== requestedStatus) {
      return void res.status(403).json({ error: 'You can only move your load to its next milestone.' });
    }

    result = db
      .prepare('UPDATE loads SET status = ? WHERE id = ? AND carrier_id = ? AND assigned_driver_id = ? AND status = ?')
      .run(requestedStatus, req.params.id, carrierId, driver.id, load.status);
  } else {
    result = db
      .prepare('UPDATE loads SET status = ? WHERE id = ? AND carrier_id = ? AND status = ?')
      .run(requestedStatus, req.params.id, carrierId, load.status);
  }

  if (result.changes === 0) {
    return void res.status(409).json({ error: 'Load status changed. Refresh and try again.' });
  }

  res.json({ ok: true });
});
operationsRouter.post('/loads/:id/assign', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { driverId, truckId, trailerId } = req.body as {
    driverId?: string;
    truckId?: string;
    trailerId?: string;
  };
  if (!driverId || !truckId) {
    res.status(400).json({ error: 'Driver ID and Truck ID are required.' });
    return;
  }

 const driverExists = db
    .prepare('SELECT id FROM drivers WHERE id = ? AND carrier_id = ?')
    .get(driverId, carrierId);
  if (!driverExists) {
    return void res.status(400).json({ error: 'Driver does not belong to this carrier.' });
  }

  const truckExists = db
    .prepare('SELECT id FROM trucks WHERE id = ? AND carrier_id = ?')
    .get(truckId, carrierId);
  if (!truckExists) {
    return void res.status(400).json({ error: 'Truck does not belong to this carrier.' });
  }

  if (trailerId) {
    const trailerExists = db
      .prepare('SELECT id FROM trailers WHERE id = ? AND carrier_id = ?')
      .get(trailerId, carrierId);
    if (!trailerExists) {
      return void res.status(400).json({ error: 'Trailer does not belong to this carrier.' });
    }
  }  const activeStatuses = "('DISPATCHED','AT_PICKUP','LOADED','IN_TRANSIT','AT_DELIVERY')";
  const driverBusy = db
    .prepare(`SELECT load_number FROM loads WHERE carrier_id = ? AND assigned_driver_id = ? AND id != ? AND status IN ${activeStatuses}`)
    .get(carrierId, driverId, req.params.id) as { load_number: string } | undefined;
  if (driverBusy) {
    res.status(409).json({ error: `Driver already has active dispatch on ${driverBusy.load_number}.` });
    return;
  }

  const truckBusy = db
    .prepare(`SELECT load_number FROM loads WHERE carrier_id = ? AND assigned_truck_id = ? AND id != ? AND status IN ${activeStatuses}`)
    .get(carrierId, truckId, req.params.id) as { load_number: string } | undefined;
  if (truckBusy) {
    res.status(409).json({ error: `Truck already has active dispatch on ${truckBusy.load_number}.` });
    return;
  }

  const existing = db.prepare('SELECT dispatch_number FROM loads WHERE id = ? AND carrier_id = ?').get(req.params.id, carrierId) as
    | { dispatch_number: string | null }
    | undefined;
  if (!existing) return void res.status(404).json({ error: 'Load not found.' });

  const dispatchNumber = existing.dispatch_number || nextSequenceId(carrierId, 'HP-DSP');
  db.prepare(`
    UPDATE loads SET assigned_driver_id = ?, assigned_truck_id = ?, assigned_trailer_id = ?, dispatch_number = ?, status = 'DISPATCHED'
    WHERE id = ? AND carrier_id = ?
  `).run(driverId, truckId, trailerId || null, dispatchNumber, req.params.id, carrierId);

  res.json({ ok: true, dispatchNumber });
});

operationsRouter.put('/loads/:id', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const existing = db.prepare('SELECT * FROM loads WHERE id = ? AND carrier_id = ?').get(req.params.id, carrierId) as
    | Record<string, any>
    | undefined;
  if (!existing) return void res.status(404).json({ error: 'Load not found.' });

  const b = req.body as Record<string, any>;
  const nextStatus = String(b.status || existing.status);
  const nextDriverId = b.assignedDriverId !== undefined ? b.assignedDriverId || null : existing.assigned_driver_id;
  const nextTruckId = b.assignedTruckId !== undefined ? b.assignedTruckId || null : existing.assigned_truck_id;
  const nextTrailerId = b.assignedTrailerId !== undefined ? b.assignedTrailerId || null : existing.assigned_trailer_id;

  if (nextDriverId) {
    const driverExists = db
      .prepare('SELECT id FROM drivers WHERE id = ? AND carrier_id = ?')
      .get(nextDriverId, carrierId);
    if (!driverExists) {
      return void res.status(400).json({ error: 'Driver does not belong to this carrier.' });
    }
  }

  if (nextTruckId) {
    const truckExists = db
      .prepare('SELECT id FROM trucks WHERE id = ? AND carrier_id = ?')
      .get(nextTruckId, carrierId);
    if (!truckExists) {
      return void res.status(400).json({ error: 'Truck does not belong to this carrier.' });
    }
  }

  if (nextTrailerId) {
    const trailerExists = db
      .prepare('SELECT id FROM trailers WHERE id = ? AND carrier_id = ?')
      .get(nextTrailerId, carrierId);
    if (!trailerExists) {
      return void res.status(400).json({ error: 'Trailer does not belong to this carrier.' });
    }
  }
  const activeStatuses = ['DISPATCHED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DELIVERY'];
  if (activeStatuses.includes(nextStatus)) {
    const placeholders = activeStatuses.map((s) => `'${s}'`).join(',');
    if (nextDriverId) {
      const driverBusy = db
        .prepare(`SELECT load_number FROM loads WHERE carrier_id = ? AND assigned_driver_id = ? AND id != ? AND status IN (${placeholders})`)
        .get(carrierId, nextDriverId, req.params.id) as { load_number: string } | undefined;
      if (driverBusy) {
        return void res.status(409).json({ error: `Driver already has active dispatch on ${driverBusy.load_number}.` });
      }
    }
    if (nextTruckId) {
      const truckBusy = db
        .prepare(`SELECT load_number FROM loads WHERE carrier_id = ? AND assigned_truck_id = ? AND id != ? AND status IN (${placeholders})`)
        .get(carrierId, nextTruckId, req.params.id) as { load_number: string } | undefined;
      if (truckBusy) {
        return void res.status(409).json({ error: `Truck already has active dispatch on ${truckBusy.load_number}.` });
      }
    }
  }

  const dispatchNumber = existing.dispatch_number || (nextDriverId ? nextSequenceId(carrierId, 'HP-DSP') : null);
  const nowIso = new Date().toISOString();

  db.prepare(`
    UPDATE loads SET
      broker_or_shipper = ?, broker_phone = ?, rate = ?, miles = ?, commodity = ?, weight_lbs = ?,
      equipment_type = ?, box_length_feet = ?, status = ?,
      assigned_driver_id = ?, assigned_truck_id = ?, assigned_trailer_id = ?, dispatch_number = ?,
      stops_json = ?, reference_numbers_json = ?, special_instructions = ?,
      route_distance_meters = ?, route_duration_sec = ?, route_polyline = ?,
      dispatcher_id = ?, dispatcher_name = ?, commission_rate_percent = ?,
      archived = ?, updated_at = ?
    WHERE id = ? AND carrier_id = ?
  `).run(
    String(b.brokerOrShipper ?? existing.broker_or_shipper).trim(),
    String(b.brokerPhone ?? existing.broker_phone ?? ''),
    Number(b.rate ?? existing.rate),
    Number(b.miles ?? existing.miles),
    String(b.commodity ?? existing.commodity),
    Number(b.weightLbs ?? existing.weight_lbs),
    b.equipmentType ?? existing.equipment_type,
    b.boxLengthFeet !== undefined ? (b.boxLengthFeet ? Number(b.boxLengthFeet) : null) : existing.box_length_feet,
    nextStatus,
    nextDriverId,
    nextTruckId,
    nextTrailerId,
    dispatchNumber,
    b.stops ? JSON.stringify(b.stops) : existing.stops_json,
    b.referenceNumbers ? JSON.stringify(b.referenceNumbers) : existing.reference_numbers_json,
    b.specialInstructions !== undefined ? String(b.specialInstructions) : existing.special_instructions,
    b.routeDistanceMeters !== undefined ? (b.routeDistanceMeters ? Number(b.routeDistanceMeters) : null) : existing.route_distance_meters,
    b.routeDurationSec !== undefined ? (b.routeDurationSec ? Number(b.routeDurationSec) : null) : existing.route_duration_sec,
    b.routePolyline !== undefined ? b.routePolyline || null : existing.route_polyline,
    b.dispatcherId !== undefined ? b.dispatcherId || null : existing.dispatcher_id,
    b.dispatcherName !== undefined ? b.dispatcherName || null : existing.dispatcher_name,
    b.commissionRatePercent !== undefined ? Number(b.commissionRatePercent) : Number(existing.commission_rate_percent ?? 8),
    b.archived !== undefined ? (b.archived ? 1 : 0) : Number(existing.archived ?? 0),
    nowIso,
    req.params.id,
    carrierId
  );

  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'LOAD_UPDATED',
    resourceType: 'LOAD',
    resourceId: existing.load_number,
  });

  res.json({ ok: true, dispatchNumber });
});

operationsRouter.delete('/loads/:id', requireRoles('OWNER', 'DISPATCHER', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const result = db.prepare('DELETE FROM loads WHERE id = ? AND carrier_id = ?').run(req.params.id, carrierId);
  if (result.changes === 0) return void res.status(404).json({ error: 'Load not found.' });
  res.json({ ok: true });
});

// HOS LOGS & DUTY STATUS
operationsRouter.post('/hos/duty', (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser;
  if (!user) return void res.status(401).json({ error: 'Authentication required.' });

  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const { driverId: requestedDriverId, status, locationCity, locationState, notes } =
    req.body as Record<string, any>;

  if (!requestedDriverId || !status) {
    return void res.status(400).json({ error: 'driverId and status are required.' });
  }

  const validDutyStatuses = new Set([
    'OFF_DUTY',
    'SLEEPER_BERTH',
    'DRIVING',
    'ON_DUTY_NOT_DRIVING',
  ]);

  if (typeof status !== 'string' || !validDutyStatuses.has(status)) {
    return void res.status(400).json({ error: 'Invalid duty status.' });
  }
  if (!['DRIVER', 'OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'].includes(user.role)) {
    return void res.status(403).json({ error: 'Insufficient permissions.' });
  }

  let driverId = String(requestedDriverId);

  if (user.role === 'DRIVER') {
    const ownDriver = db.prepare(
      'SELECT id, assigned_truck_id FROM drivers WHERE carrier_id = ? AND LOWER(email) = LOWER(?) LIMIT 1'
    ).get(carrierId, user.email) as
      | { id: string; assigned_truck_id: string | null }
      | undefined;

    if (!ownDriver || ownDriver.id !== driverId) {
      return void res.status(403).json({ error: 'You can only update your own duty status.' });
    }
  }

  const driver = db.prepare(
    'SELECT id, assigned_truck_id FROM drivers WHERE id = ? AND carrier_id = ?'
  ).get(driverId, carrierId) as
    | { id: string; assigned_truck_id: string | null }
    | undefined;

  if (!driver) return void res.status(404).json({ error: 'Driver not found.' });

  const truck = driver.assigned_truck_id
    ? (db.prepare(
        'SELECT odometer, engine_hours FROM trucks WHERE id = ? AND carrier_id = ?'
      ).get(driver.assigned_truck_id, carrierId) as
        | { odometer: number; engine_hours: number }
        | undefined)
    : undefined;

  const nowIso = new Date().toISOString();

  db.prepare(
    'UPDATE hos_logs SET end_time = ? WHERE carrier_id = ? AND driver_id = ? AND end_time IS NULL'
  ).run(nowIso, carrierId, driverId);

  const id = 'hos-' + crypto.randomUUID();

  db.prepare(`
    INSERT INTO hos_logs (
      id, carrier_id, driver_id, status, start_time, location_city,
      location_state, odometer, engine_hours, notes, is_certified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    id,
    carrierId,
    driverId,
    status,
    nowIso,
    String(locationCity || 'En Route'),
    String(locationState || 'US'),
    truck?.odometer ?? 0,
    truck?.engine_hours ?? 0,
    String(notes || '')
  );

  db.prepare(
    'UPDATE drivers SET current_duty_status = ?, status_since = ? WHERE id = ? AND carrier_id = ?'
  ).run(status, nowIso, driverId, carrierId);

  res.status(201).json({ id });
});

 operationsRouter.patch('/hos/:id/certify', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const result = db.prepare(
    'UPDATE hos_logs SET is_certified = 1 WHERE id = ? AND carrier_id = ?'
  ).run(req.params.id, carrierId);

  if (result.changes === 0) {
    return void res.status(404).json({ error: 'HOS log not found.' });
  }

  res.json({ ok: true });
});
// DVIR
operationsRouter.post('/dvir', (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser;
  if (!user) return void res.status(401).json({ error: 'Authentication required.' });

  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  if (!['DRIVER', 'OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'].includes(user.role)) {
    return void res.status(403).json({ error: 'Insufficient permissions.' });
  }

  const b = req.body as Record<string, any>;
  const driverId = String(b.driverId || '');
  const truckId = String(b.truckId || '');
  const type = b.type || 'PRE_TRIP';
  const defects = b.defects === undefined ? [] : b.defects;
  const odometer = Number(b.odometer ?? 0);

  if (!driverId || !truckId) {
    return void res.status(400).json({ error: 'driverId and truckId are required.' });
  }

  if (!['PRE_TRIP', 'POST_TRIP'].includes(type)) {
    return void res.status(400).json({ error: 'Invalid inspection type.' });
  }

  if (!Array.isArray(defects)) {
    return void res.status(400).json({ error: 'Defects must be an array.' });
  }

  if (!Number.isFinite(odometer) || odometer < 0) {
    return void res.status(400).json({ error: 'Invalid odometer reading.' });
  }

  const driver = db.prepare(
    'SELECT id, name, email, assigned_truck_id FROM drivers WHERE id = ? AND carrier_id = ?'
  ).get(driverId, carrierId) as
    | { id: string; name: string; email: string; assigned_truck_id: string | null }
    | undefined;

  if (!driver) return void res.status(404).json({ error: 'Driver not found.' });

  const truck = db.prepare(
    'SELECT id, assigned_driver_id FROM trucks WHERE id = ? AND carrier_id = ?'
  ).get(truckId, carrierId) as
    | { id: string; assigned_driver_id: string | null }
    | undefined;

  if (!truck) return void res.status(404).json({ error: 'Truck not found.' });

  if (user.role === 'DRIVER') {
    const ownDriver = db.prepare(
      'SELECT id, assigned_truck_id FROM drivers WHERE carrier_id = ? AND LOWER(email) = LOWER(?) LIMIT 1'
    ).get(carrierId, user.email) as
      | { id: string; assigned_truck_id: string | null }
      | undefined;

    if (!ownDriver || ownDriver.id !== driverId) {
      return void res.status(403).json({ error: 'You can only submit your own inspection.' });
    }

    if (
      ownDriver.assigned_truck_id !== truckId &&
      truck.assigned_driver_id !== ownDriver.id
    ) {
      return void res.status(403).json({ error: 'This truck is not assigned to you.' });
    }
  }

  const trailerId = b.trailerId ? String(b.trailerId) : null;

  if (trailerId) {
    const trailer = db.prepare(
      'SELECT id, assigned_truck_id FROM trailers WHERE id = ? AND carrier_id = ?'
    ).get(trailerId, carrierId) as
      | { id: string; assigned_truck_id: string | null }
      | undefined;

    if (!trailer) return void res.status(404).json({ error: 'Trailer not found.' });

    if (trailer.assigned_truck_id && trailer.assigned_truck_id !== truckId) {
      return void res.status(400).json({ error: 'Trailer is not assigned to this truck.' });
    }
  }

  const id = 'dvir-' + crypto.randomUUID();

  db.prepare(`
    INSERT INTO dvir_inspections (
      id, carrier_id, type, date, driver_id, truck_id, trailer_id, odometer,
      location_city, location_state, defects_json, condition_satisfactory, driver_signature
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    type,
    b.date || new Date().toISOString(),
    driverId,
    truckId,
    trailerId,
    odometer,
    String(b.locationCity || ''),
    String(b.locationState || ''),
    JSON.stringify(defects),
    b.conditionSatisfactory ? 1 : 0,
    String(b.driverSignature || user.name || driver.name)
  );

  res.status(201).json({ id });
});

operationsRouter.post(
  '/dvir/:inspectionId/defects/:defectId/resolve',
  requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const carrierId = getEffectiveCarrierId(req);
    if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

    const row = db.prepare(
      'SELECT defects_json FROM dvir_inspections WHERE id = ? AND carrier_id = ?'
    ).get(req.params.inspectionId, carrierId) as
      | { defects_json: string }
      | undefined;

    if (!row) return void res.status(404).json({ error: 'Inspection not found.' });

    const defects = safeJsonParse<any[]>(row.defects_json, []).map((d) =>
      d.id === req.params.defectId
        ? {
            ...d,
            resolved: true,
            resolvedDate: new Date().toISOString(),
            resolvedBy: req.body.resolvedBy || req.authUser?.name
          }
        : d
    );

    const allResolved = defects.every((d) => d.resolved);

    db.prepare(
      'UPDATE dvir_inspections SET defects_json = ?, condition_satisfactory = ? WHERE id = ? AND carrier_id = ?'
    ).run(
      JSON.stringify(defects),
      allResolved ? 1 : 0,
      req.params.inspectionId,
      carrierId
    );

    res.json({ ok: true });
  }
);
// RENEWALS
operationsRouter.post('/renewals', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const id = 'rnw-' + crypto.randomUUID();
  db.prepare(`
    INSERT INTO renewals (id, carrier_id, category, title, entity_name, entity_type, expiration_date, days_remaining, status, responsible_person, document_ref)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    b.category || 'PERMIT',
    b.title || '',
    b.entityName || '',
    b.entityType || 'TRUCK',
    b.expirationDate || new Date().toISOString().split('T')[0],
    daysBetweenToday(b.expirationDate || ''),
    'CURRENT',
    b.responsiblePerson || '',
    b.documentRef || null
  );
  res.status(201).json({ id });
});

operationsRouter.patch('/renewals/:id/status', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  db.prepare('UPDATE renewals SET status = ? WHERE id = ? AND carrier_id = ?').run(
    req.body.status || 'CURRENT',
    req.params.id,
    carrierId
  );
  res.json({ ok: true });
});

// FUEL
operationsRouter.post('/fuel', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const id = 'fuel-' + crypto.randomUUID();
  const gallons = Number(b.gallons);
  const ppg = Number(b.pricePerGallon);
  const totalCost = Number(b.totalCost ?? gallons * ppg);
  const odometer = Number(b.odometer ?? 0);

  if (!Number.isFinite(gallons) || gallons <= 0 ||
      !Number.isFinite(ppg) || ppg <= 0 ||
      !Number.isFinite(totalCost) || totalCost <= 0 ||
      !Number.isFinite(odometer) || odometer < 0) {
    return void res.status(400).json({ error: 'Fuel gallons, price, total cost, and odometer must be valid positive amounts.' });
  }
  if (b.driverId && !db.prepare('SELECT id FROM drivers WHERE id = ? AND carrier_id = ?').get(b.driverId, carrierId)) {
    return void res.status(400).json({ error: 'Driver does not belong to this carrier.' });
  }
  if (b.truckId && !db.prepare('SELECT id FROM trucks WHERE id = ? AND carrier_id = ?').get(b.truckId, carrierId)) {
    return void res.status(400).json({ error: 'Truck does not belong to this carrier.' });
  }
  db.prepare(`
    INSERT INTO fuel_records (id, carrier_id, driver_id, truck_id, date, station_name, city, state, gallons, price_per_gallon, total_cost, odometer, fuel_type, payment_method, receipt_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    b.driverId || '',
    b.truckId || '',
    b.date || new Date().toISOString(),
    String(b.stationName || 'Travel Center'),
    String(b.city || ''),
    String(b.state || '').toUpperCase(),
    gallons,
    ppg,
    totalCost,
    odometer,
    b.fuelType || 'DIESEL',
    String(b.paymentMethod || 'Fleet Card'),
    String(b.receiptNumber || '')
  );
  res.status(201).json({ id });
});

operationsRouter.delete('/fuel/:id', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  db.prepare('DELETE FROM fuel_records WHERE id = ? AND carrier_id = ?').run(req.params.id, carrierId);
  res.json({ ok: true });
});

// EXPENSES (atomic HP-EXP-0001)
operationsRouter.post('/expenses', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const id = 'exp-' + crypto.randomUUID();
  const amount = Number(b.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return void res.status(400).json({ error: 'Expense amount must be greater than $0.00.' });
  }
  if (b.driverId && !db.prepare('SELECT id FROM drivers WHERE id = ? AND carrier_id = ?').get(b.driverId, carrierId)) {
    return void res.status(400).json({ error: 'Driver does not belong to this carrier.' });
  }
  if (b.truckId && !db.prepare('SELECT id FROM trucks WHERE id = ? AND carrier_id = ?').get(b.truckId, carrierId)) {
    return void res.status(400).json({ error: 'Truck does not belong to this carrier.' });
  }
  const expenseNumber = nextSequenceId(carrierId, 'HP-EXP');
  db.prepare(`
    INSERT INTO expenses (id, carrier_id, expense_number, driver_id, truck_id, date, category, description, amount, state, status, receipt_note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    expenseNumber,
    b.driverId || '',
    b.truckId || null,
    b.date || new Date().toISOString(),
    b.category || 'MISC',
    String(b.description || ''),
    amount,
    String(b.state || '').toUpperCase(),
    b.status || 'PENDING_APPROVAL',
    b.receiptNote || null
  );
  res.status(201).json({ id, expenseNumber });
});

operationsRouter.patch('/expenses/:id/approve', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const expense = db.prepare(
    'SELECT status FROM expenses WHERE id = ? AND carrier_id = ?'
  ).get(req.params.id, carrierId) as { status: string } | undefined;
  if (!expense) return void res.status(404).json({ error: 'Expense not found.' });
  if (expense.status !== 'PENDING_APPROVAL') {
    return void res.status(409).json({ error: 'Only pending expenses can be approved.' });
  }
  const result = db.prepare(
    "UPDATE expenses SET status = 'APPROVED' WHERE id = ? AND carrier_id = ? AND status = 'PENDING_APPROVAL'"
  ).run(req.params.id, carrierId);
  if (result.changes === 0) return void res.status(409).json({ error: 'Expense status changed. Refresh and try again.' });
  res.json({ ok: true });
});

// MAINTENANCE (atomic HP-MNT-0001)
operationsRouter.post('/maintenance', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const id = 'mwo-' + crypto.randomUUID();
  const cost = Number(b.cost ?? 0);
  const odometerAtService = Number(b.odometerAtService ?? 0);
  const maintenanceStatuses = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'];
  const maintenanceStatus = String(b.status || 'SCHEDULED').toUpperCase();

  if (!Number.isFinite(cost) || cost < 0 ||
      !Number.isFinite(odometerAtService) || odometerAtService < 0) {
    return void res.status(400).json({ error: 'Maintenance cost and odometer must be valid non-negative amounts.' });
  }
  if (!maintenanceStatuses.includes(maintenanceStatus)) {
    return void res.status(400).json({ error: 'Invalid maintenance status.' });
  }
  if (b.truckId && !db.prepare('SELECT id FROM trucks WHERE id = ? AND carrier_id = ?').get(b.truckId, carrierId)) {
    return void res.status(400).json({ error: 'Truck does not belong to this carrier.' });
  }

  const workOrderNumber = nextSequenceId(carrierId, 'HP-MNT');
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO maintenance_orders (id, carrier_id, work_order_number, truck_id, service_type, description, created_date, scheduled_date, odometer_at_service, vendor_name, cost, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    workOrderNumber,
    b.truckId || '',
    b.serviceType || 'PM_B',
    String(b.description || ''),
    nowIso,
    b.scheduledDate || nowIso.split('T')[0],
    odometerAtService,
    String(b.vendorName || ''),
    cost,
    maintenanceStatus,
    String(b.notes || '')
  );
  res.status(201).json({ id, workOrderNumber });
});

operationsRouter.patch('/maintenance/:id/status', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const status = String((req.body as { status?: string }).status || 'COMPLETED').toUpperCase();
  if (!['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'].includes(status)) {
    return void res.status(400).json({ error: 'Invalid maintenance status.' });
  }
  const result = db.prepare(
    'UPDATE maintenance_orders SET status = ?, completed_date = ? WHERE id = ? AND carrier_id = ?'
  ).run(status, status === 'COMPLETED' ? new Date().toISOString() : null, req.params.id, carrierId);
  if (result.changes === 0) return void res.status(404).json({ error: 'Maintenance order not found.' });
  res.json({ ok: true });
});

// SETTLEMENTS (atomic HP-PAY-0001 computed from completed loads + approved reimbursements)
operationsRouter.post('/settlements/generate', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { driverId, weekEndingDate } = req.body as { driverId?: string; weekEndingDate?: string };
  if (!driverId) return void res.status(400).json({ error: 'Driver ID is required.' });

  const driver = db.prepare('SELECT pay_type, pay_rate FROM drivers WHERE id = ? AND carrier_id = ?').get(driverId, carrierId) as
    | { pay_type: string; pay_rate: number }
    | undefined;
  if (!driver) return void res.status(404).json({ error: 'Driver not found.' });
  if (!['PER_MILE', 'PERCENTAGE', 'HOURLY'].includes(driver.pay_type)) {
    return void res.status(400).json({ error: 'Driver pay type is invalid.' });
  }
  if (!Number.isFinite(Number(driver.pay_rate)) || Number(driver.pay_rate) < 0 ||
      (driver.pay_type === 'PERCENTAGE' && Number(driver.pay_rate) > 100)) {
    return void res.status(400).json({ error: 'Driver pay rate is invalid.' });
  }
  if (driver.pay_type === 'HOURLY') {
    return void res.status(400).json({ error: 'Hourly settlement requires recorded work hours and is not supported yet.' });
  }

  const effectiveWeekEndingDate = weekEndingDate || new Date().toISOString().split('T')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveWeekEndingDate) ||
      !Number.isFinite(Date.parse(effectiveWeekEndingDate)) ||
      new Date(effectiveWeekEndingDate).toISOString().split('T')[0] !== effectiveWeekEndingDate) {
    return void res.status(400).json({ error: 'Week ending date must be a valid YYYY-MM-DD date.' });
  }

  const driverLoads = db
    .prepare(
      "SELECT id, miles, rate FROM loads WHERE carrier_id = ? AND assigned_driver_id = ? AND status IN ('DELIVERED','COMPLETED') AND settlement_id IS NULL"
    )
    .all(carrierId, driverId) as { id: string; miles: number; rate: number }[];

  const approvedExpenses = db
    .prepare(
      "SELECT id, description, amount FROM expenses WHERE carrier_id = ? AND driver_id = ? AND status = 'APPROVED' AND settlement_id IS NULL"
    )
    .all(carrierId, driverId) as { id: string; description: string; amount: number }[];

  if (driverLoads.length === 0 && approvedExpenses.length === 0) {
    res.status(400).json({
      error: 'No unsettled delivered loads or approved expenses available for this driver.',
    });
    return;
  }

  const totalMiles = driverLoads.reduce((s, l) => s + Number(l.miles), 0);
  const totalRev = driverLoads.reduce((s, l) => s + Number(l.rate), 0);
  const grossPay =
    driver.pay_type === 'PERCENTAGE'
      ? Number(((totalRev * driver.pay_rate) / 100).toFixed(2))
      : Number((totalMiles * driver.pay_rate).toFixed(2));

  const reimbursements = approvedExpenses.map((e) => ({ description: e.description, amount: Number(e.amount) }));
  const reimbTotal = reimbursements.reduce((s, r) => s + r.amount, 0);
  const netPay = Number((grossPay + reimbTotal).toFixed(2));

  const id = 'stl-' + crypto.randomUUID();
  const statementNumber = nextSequenceId(carrierId, 'HP-PAY');

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO settlements (id, carrier_id, statement_number, driver_id, week_ending_date, total_miles, gross_pay, load_count, deductions_json, reimbursements_json, net_pay, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 'DRAFT')
    `).run(
      id,
      carrierId,
      statementNumber,
      driverId,
      effectiveWeekEndingDate,
      totalMiles,
      grossPay,
      driverLoads.length,
      JSON.stringify(reimbursements),
      netPay
    );

    const markLoad = db.prepare('UPDATE loads SET settlement_id = ? WHERE id = ? AND carrier_id = ?');
    for (const ld of driverLoads) {
      markLoad.run(id, ld.id, carrierId);
    }
    const markExpense = db.prepare("UPDATE expenses SET settlement_id = ?, status = 'REIMBURSED' WHERE id = ? AND carrier_id = ?");
    for (const ex of approvedExpenses) {
      markExpense.run(id, ex.id, carrierId);
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }

  res.status(201).json({ id, statementNumber, grossPay, netPay, settledLoadCount: driverLoads.length });
});

operationsRouter.patch('/settlements/:id/status', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const status = String((req.body as { status?: string }).status || 'PAID').toUpperCase();
  if (!['DRAFT', 'APPROVED', 'PAID'].includes(status)) {
    return void res.status(400).json({ error: 'Invalid settlement status.' });
  }
  const settlement = db.prepare(
    'SELECT status FROM settlements WHERE id = ? AND carrier_id = ?'
  ).get(req.params.id, carrierId) as { status: string } | undefined;
  if (!settlement) return void res.status(404).json({ error: 'Settlement not found.' });

  const allowedNextStatus: Record<string, string> = {
    DRAFT: 'APPROVED',
    APPROVED: 'PAID',
  };
  if (allowedNextStatus[settlement.status] !== status) {
    return void res.status(409).json({ error: 'Invalid settlement transition. Use DRAFT → APPROVED → PAID.' });
  }

  const result = db.prepare(
    'UPDATE settlements SET status = ?, payment_date = ? WHERE id = ? AND carrier_id = ? AND status = ?'
  ).run(status, status === 'PAID' ? new Date().toISOString().split('T')[0] : null,
    req.params.id, carrierId, settlement.status);
  if (result.changes === 0) return void res.status(409).json({ error: 'Settlement status changed. Refresh and try again.' });
  res.json({ ok: true });
});


// DOCUMENTS WITH LOCAL OR PRIVATE NEON OBJECT STORAGE

const DOCUMENT_CATEGORIES = new Set([
  'CDL', 'MEDICAL_CARD', 'INSURANCE', 'CAB_CARD', 'IFTA_LICENSE',
  'ANNUAL_INSPECTION', 'PERMIT', 'BOL', 'POD', 'RATE_CONFIRMATION', 'OTHER',
]);

const DOCUMENT_ENTITY_TYPES = new Set(['DRIVER', 'TRUCK', 'COMPANY', 'LOAD']);

function isValidDocumentDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

type DocumentStorage = ReturnType<typeof createNeonObjectStorage>;

let documentStorageFactory: () => DocumentStorage | null = () => {
  const config = getNeonStorageConfig();
  return config ? createNeonObjectStorage(config) : null;
};

export function setDocumentStorageFactoryForTests(
  factory: () => DocumentStorage | null
): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Document storage injection is only available in tests.');
  }
  documentStorageFactory = factory;
}

export function getDocumentStorage() {
  return documentStorageFactory();
}

operationsRouter.post('/documents', async (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return void res.status(400).json({ error: 'Invalid document request.' });
  }

  const body = req.body as Record<string, unknown>;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 200) {
    return void res.status(400).json({ error: 'Document title must be between 1 and 200 characters.' });
  }

  const category = body.category === undefined ? 'OTHER' : body.category;
  const entityType = body.entityType === undefined ? 'COMPANY' : body.entityType;
  if (typeof category !== 'string' || !DOCUMENT_CATEGORIES.has(category)) {
    return void res.status(400).json({ error: 'Invalid document category.' });
  }
  if (typeof entityType !== 'string' || !DOCUMENT_ENTITY_TYPES.has(entityType)) {
    return void res.status(400).json({ error: 'Invalid document entity type.' });
  }

  const today = new Date().toISOString().split('T')[0];
  const issuedDate = body.issuedDate === undefined ? today : body.issuedDate;
  const expirationDate = body.expirationDate === undefined ? today : body.expirationDate;
  if (!isValidDocumentDate(issuedDate) || !isValidDocumentDate(expirationDate)) {
    return void res.status(400).json({ error: 'Document dates must be valid YYYY-MM-DD dates.' });
  }

  const entityId = body.entityId === undefined ? carrierId : body.entityId;
  const documentNumber = body.documentNumber === undefined ? null : body.documentNumber;
  if (typeof entityId !== 'string' || !entityId.trim() || entityId.length > 200) {
    return void res.status(400).json({ error: 'Invalid document entity.' });
  }

  const normalizedEntityId = entityId.trim();
  let entityBelongsToCarrier = false;
  if (entityType === 'COMPANY') {
    entityBelongsToCarrier = normalizedEntityId === carrierId;
  } else {
    const entityTables: Record<string, string> = {
      DRIVER: 'drivers', TRUCK: 'trucks', LOAD: 'loads',
    };
    const table = entityTables[entityType];
    if (table) {
      entityBelongsToCarrier = Boolean(db.prepare(
        `SELECT id FROM ${table} WHERE id = ? AND carrier_id = ?`
      ).get(normalizedEntityId, carrierId));
    }
  }
  if (!entityBelongsToCarrier) {
    return void res.status(400).json({
      error: 'Document entity does not belong to this carrier workspace.',
    });
  }

  if (documentNumber !== null &&
      (typeof documentNumber !== 'string' || documentNumber.length > 100)) {
    return void res.status(400).json({ error: 'Invalid document number.' });
  }

  const hasFileData = body.fileBase64 !== undefined && body.fileBase64 !== null;
  const hasFileMetadata = body.fileName !== undefined || body.mimeType !== undefined;
  if (!hasFileData && hasFileMetadata) {
    return void res.status(400).json({ error: 'File content is required when file metadata is supplied.' });
  }

  let validatedFile: ReturnType<typeof validateDocumentUpload> | null = null;
  if (hasFileData) {
    validatedFile = validateDocumentUpload({
      fileBase64: body.fileBase64,
      fileName: body.fileName,
      mimeType: body.mimeType,
    });
    if (!validatedFile.ok) {
      return void res.status(validatedFile.status).json({ error: validatedFile.error });
    }
  }

  const id = `doc-${crypto.randomUUID()}`;
  let storagePath: string | null = null;
  let fullPath: string | null = null;
  let cloudStorage: ReturnType<typeof createNeonObjectStorage> | null = null;
  let cloudKey: string | null = null;
  let fileCreated = false;

  try {
    if (validatedFile) {
      cloudStorage = getDocumentStorage();

      if (cloudStorage) {
        cloudKey = `carriers/${encodeURIComponent(carrierId)}/documents/${id}${validatedFile.extension}`;
        await cloudStorage.put(cloudKey, validatedFile.buffer, validatedFile.mimeType);
        storagePath = `neon:${cloudKey}`;
      } else {
        const localName = `${id}${validatedFile.extension}`;
        fullPath = resolveDocumentStoragePath(UPLOADS_DIR, localName);
        if (!fullPath) {
          return void res.status(400).json({ error: 'Invalid document storage path.' });
        }
        fs.writeFileSync(fullPath, validatedFile.buffer, { flag: 'wx', mode: 0o600 });
        fileCreated = true;
        storagePath = localName;
      }
    }

    db.prepare(`
      INSERT INTO documents (
        id, carrier_id, title, category, issued_date, expiration_date, entity_id,
        entity_type, document_number, file_name, mime_type, file_size_bytes,
        storage_path, verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id, carrierId, title, category, issuedDate, expirationDate,
      normalizedEntityId, entityType, documentNumber,
      validatedFile?.fileName ?? null,
      validatedFile?.mimeType ?? null,
      validatedFile?.buffer.length ?? null,
      storagePath, new Date().toISOString()
    );
  } catch {
    if (fileCreated && fullPath) {
      try { fs.unlinkSync(fullPath); } catch {
        console.error('[HaulPilot Documents] Local upload cleanup failed.');
      }
    }
    if (cloudStorage && cloudKey) {
      try { await cloudStorage.delete(cloudKey); } catch {
        console.error('[HaulPilot Documents] Cloud upload cleanup failed.');
      }
    }
    console.error('[HaulPilot Documents] Document creation failed.');
    return void res.status(500).json({ error: 'Document could not be saved.' });
  }

  return void res.status(201).json({
    id,
    fileUrl: storagePath ? `/api/documents/${id}/file` : undefined,
  });
});

operationsRouter.get('/documents/:id/file', async (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });

  const row = db.prepare(
    'SELECT storage_path, file_name FROM documents WHERE id = ? AND carrier_id = ?'
  ).get(req.params.id, carrierId) as
    | { storage_path: string | null; file_name: string | null }
    | undefined;

  if (!row?.storage_path) {
    return void res.status(404).json({ error: 'Uploaded file not found.' });
  }

  const downloadName = path.basename(row.file_name || row.storage_path)
    .replace(/[\r\n"]/g, '_').slice(0, 150) || 'document';

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');

  if (row.storage_path.startsWith('neon:')) {
    const key = row.storage_path.slice(5);
    try {
      const storage = getDocumentStorage();
      if (!storage) {
        return void res.status(503).json({ error: 'Document storage is unavailable.' });
      }
      const stored = await storage.get(key);
      if (stored.body.length > 10 * 1024 * 1024) {
        return void res.status(413).json({ error: 'Stored document exceeds the permitted size.' });
      }
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      return void res.status(200).send(stored.body);
    } catch {
      console.error('[HaulPilot Documents] Cloud download failed.');
      return void res.status(502).json({ error: 'Uploaded file could not be retrieved.' });
    }
  }

  const fullPath = resolveDocumentStoragePath(UPLOADS_DIR, row.storage_path);
  if (!fullPath) {
    console.error('[HaulPilot Documents] Unsafe stored file path rejected.');
    return void res.status(404).json({ error: 'Uploaded file not found.' });
  }

  try {
    if (!fs.statSync(fullPath).isFile()) {
      return void res.status(404).json({ error: 'Uploaded file not found.' });
    }
  } catch {
    return void res.status(404).json({ error: 'Uploaded file not found.' });
  }

  return void res.download(fullPath, downloadName);
});


operationsRouter.delete(
  '/documents/:id',
  requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res: Response) => {
    const carrierId = getEffectiveCarrierId(req);
    if (!carrierId) {
      return void res.status(400).json({ error: 'Carrier workspace required.' });
    }

    let row: { storage_path: string | null } | undefined;

    try {
      db.exec('BEGIN IMMEDIATE');

      row = db.prepare(
        'SELECT storage_path FROM documents WHERE id = ? AND carrier_id = ?'
      ).get(req.params.id, carrierId) as
        | { storage_path: string | null }
        | undefined;

      if (!row) {
        db.exec('COMMIT');
        return void res.status(404).json({ error: 'Document not found.' });
      }

      if (row.storage_path?.startsWith('neon:')) {
        const storageKey = row.storage_path.slice(5);

        if (
          !storageKey ||
          storageKey.length > 900 ||
          storageKey.startsWith('/') ||
          storageKey.includes('\\') ||
          storageKey.split('/').some(
            part => !part || part === '.' || part === '..'
          )
        ) {
          throw new Error('Invalid cloud storage key.');
        }

        const now = new Date().toISOString();

        db.prepare(`
          INSERT OR IGNORE INTO document_storage_cleanup (
            id, carrier_id, storage_key, status, attempts,
            next_attempt_at, lease_until, last_error, created_at, updated_at
          ) VALUES (?, ?, ?, 'PENDING', 0, ?, NULL, '', ?, ?)
        `).run(
          crypto.randomUUID(),
          carrierId,
          storageKey,
          now,
          now,
          now
        );
      }

      const deleted = db.prepare(
        'DELETE FROM documents WHERE id = ? AND carrier_id = ?'
      ).run(req.params.id, carrierId);

      if (deleted.changes !== 1) {
        throw new Error('Document deletion conflict.');
      }

      db.exec('COMMIT');
    } catch {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback errors.
      }

      console.error('[HaulPilot Documents] Deletion transaction failed.');
      return void res.status(500).json({
        error: 'Document could not be deleted. Please try again.'
      });
    }

    if (row.storage_path?.startsWith('neon:')) {
      try {
        await processPendingDocumentStorageCleanup(
          () => {
            const storage = getDocumentStorage();
            return storage
              ? { delete: (key: string) => storage.delete(key) }
              : null;
          },
          { limit: 1, carrierId }
        );
      } catch {
        console.error('[HaulPilot Documents] Queued cleanup attempt failed.');
      }
    } else if (row.storage_path) {
      const fullPath = resolveDocumentStoragePath(
        UPLOADS_DIR,
        row.storage_path
      );

      if (fullPath) {
        try {
          fs.unlinkSync(fullPath);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            console.error('[HaulPilot Documents] Local cleanup failed.');
          }
        }
      } else {
        console.error('[HaulPilot Documents] Unsafe local file path rejected.');
      }
    }

    return void res.json({ ok: true });
  }
);


// INVOICES (atomic HP-INV-0001)
operationsRouter.post('/invoices', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const id = 'inv-' + crypto.randomUUID();
  const invoiceNumber = nextSequenceId(carrierId, 'HP-INV');
  const amount =
    Number(b.linehaulAmount || 0) +
    Number(b.fuelSurcharge || 0) +
    Number(b.detentionAmount || 0) +
    Number(b.lumperAmount || 0) ||
    Number(b.amount || 0);

  db.prepare(`
    INSERT INTO invoices (
      id, carrier_id, invoice_number, load_id, load_number, broker_id, broker_name,
      issue_date, due_date, amount, linehaul_amount, fuel_surcharge, detention_amount, lumper_amount, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    invoiceNumber,
    b.loadId || '',
    b.loadNumber || '',
    b.brokerId || '',
    b.brokerName || '',
    b.issueDate || new Date().toISOString().split('T')[0],
    b.dueDate || new Date(Date.now() + 30 * 86400_000).toISOString().split('T')[0],
    amount,
    Number(b.linehaulAmount || amount),
    Number(b.fuelSurcharge || 0),
    Number(b.detentionAmount || 0),
    Number(b.lumperAmount || 0),
    b.status || 'SUBMITTED',
    b.notes || null
  );
  res.status(201).json({ id, invoiceNumber });
});

operationsRouter.patch('/invoices/:id/status', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { status } = req.body as { status?: string };
  const inv = db.prepare('SELECT id, amount, status FROM invoices WHERE id = ? AND carrier_id = ?').get(req.params.id, carrierId) as
    | { id: string; amount: number; status: string }
    | undefined;
  if (!inv) return void res.status(404).json({ error: 'Invoice not found.' });
  const targetStatus = status || 'PAID';
  if (targetStatus === 'PAID' && inv.status === 'PAID') {
    return void res.status(409).json({ error: 'Invoice is already marked PAID. Duplicate payment blocked.' });
  }
  const today = new Date().toISOString().split('T')[0];
  db.prepare('UPDATE invoices SET status = ?, payment_date = ?, paid_amount = CASE WHEN ? = \'PAID\' THEN amount ELSE paid_amount END WHERE id = ? AND carrier_id = ?').run(
    targetStatus,
    targetStatus === 'PAID' ? today : null,
    targetStatus,
    req.params.id,
    carrierId
  );
  res.json({ ok: true });
});

operationsRouter.get('/invoices/:id/payments', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const inv = db.prepare('SELECT id FROM invoices WHERE id = ? AND carrier_id = ?').get(req.params.id, carrierId);
  if (!inv) return void res.status(404).json({ error: 'Invoice not found.' });
  const payments = db
    .prepare('SELECT * FROM invoice_payments WHERE carrier_id = ? AND invoice_id = ? ORDER BY created_at DESC')
    .all(carrierId, req.params.id)
    .map((p: any) => ({
      id: p.id,
      carrierId: p.carrier_id,
      invoiceId: p.invoice_id,
      amount: Number(p.amount),
      paymentMethod: p.payment_method,
      referenceNumber: p.reference_number,
      paymentDate: p.payment_date,
      notes: p.notes || '',
      recordedBy: p.recorded_by || '',
      createdAt: p.created_at,
    }));
  res.json({ payments });
});

operationsRouter.post('/invoices/:id/payments', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { amount, paymentMethod, referenceNumber, paymentDate, notes } = req.body as {
    amount?: number;
    paymentMethod?: string;
    referenceNumber?: string;
    paymentDate?: string;
    notes?: string;
  };

  const payAmount = Number(amount || 0);
  if (Number.isNaN(payAmount) || payAmount <= 0) {
    return void res.status(400).json({ error: 'Payment amount must be greater than $0.00.' });
  }
  const cleanRef = String(referenceNumber || '').trim();
  if (!cleanRef) {
    return void res.status(400).json({ error: 'A unique payment reference / check / trace number is required.' });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const inv = db
      .prepare('SELECT id, invoice_number, amount, paid_amount, status FROM invoices WHERE id = ? AND carrier_id = ?')
      .get(req.params.id, carrierId) as
      | { id: string; invoice_number: string; amount: number; paid_amount: number | null; status: string }
      | undefined;

    if (!inv) {
      db.exec('ROLLBACK');
      return void res.status(404).json({ error: 'Invoice not found.' });
    }
    if (inv.status === 'PAID') {
      db.exec('ROLLBACK');
      return void res.status(409).json({ error: `Invoice ${inv.invoice_number} is already PAID. Duplicate payment rejected.` });
    }

    const currentPaid = Number(inv.paid_amount ?? 0);
    const remaining = Number((Number(inv.amount) - currentPaid).toFixed(2));
    if (payAmount > remaining + 0.01) {
      db.exec('ROLLBACK');
      return void res.status(400).json({
        error: `Payment $${payAmount.toFixed(2)} exceeds remaining invoice balance ($${remaining.toFixed(2)}).`,
      });
    }

    const dupRef = db
      .prepare('SELECT id FROM invoice_payments WHERE carrier_id = ? AND reference_number = ?')
      .get(carrierId, cleanRef);
    if (dupRef) {
      db.exec('ROLLBACK');
      return void res.status(409).json({ error: `Duplicate payment reference "${cleanRef}" already exists.` });
    }

    const id = 'pay-' + crypto.randomUUID();
    const payDate = paymentDate || new Date().toISOString().split('T')[0];
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO invoice_payments (
        id, carrier_id, invoice_id, amount, payment_method, reference_number, payment_date, notes, recorded_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      carrierId,
      inv.id,
      payAmount,
      String(paymentMethod || 'ACH').trim(),
      cleanRef,
      payDate,
      String(notes || '').trim(),
      req.authUser?.email || 'system',
      nowIso
    );

    const newPaid = Number((currentPaid + payAmount).toFixed(2));
    const nextStatus = newPaid >= Number(inv.amount) - 0.01 ? 'PAID' : 'PARTIAL';
    db.prepare('UPDATE invoices SET paid_amount = ?, status = ?, payment_date = ? WHERE id = ? AND carrier_id = ?').run(
      newPaid,
      nextStatus,
      nextStatus === 'PAID' ? payDate : null,
      inv.id,
      carrierId
    );

    db.exec('COMMIT');

    recordAuditLog({
      carrierId,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      action: 'INVOICE_PAYMENT_RECORDED',
      resourceType: 'INVOICE',
      resourceId: inv.invoice_number,
      details: `$${payAmount.toFixed(2)} via ${paymentMethod || 'ACH'} (Ref ${cleanRef}) -> ${nextStatus}`,
    });

    res.status(201).json({
      id,
      invoiceId: inv.id,
      paidAmount: newPaid,
      remainingBalance: Math.max(0, Number((Number(inv.amount) - newPaid).toFixed(2))),
      status: nextStatus,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to record invoice payment.' });
  }
});

// FACTORING
operationsRouter.post('/factoring', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const invoiceIds = Array.isArray(b.invoiceIds) ? (b.invoiceIds.filter((x) => typeof x === 'string') as string[]) : [];

  let matchedInvoices: Array<{ id: string; amount: number; status: string }> = [];
  if (invoiceIds.length > 0) {
    matchedInvoices = invoiceIds
      .map((invId) =>
        db.prepare('SELECT id, amount, status FROM invoices WHERE id = ? AND carrier_id = ?').get(invId, carrierId) as
          | { id: string; amount: number; status: string }
          | undefined
      )
      .filter((x): x is { id: string; amount: number; status: string } => Boolean(x));

    if (matchedInvoices.length !== invoiceIds.length) {
      return void res.status(404).json({ error: 'One or more selected invoices were not found.' });
    }
    const ineligible = matchedInvoices.find((inv) => ['PAID', 'FACTORING_PENDING', 'FACTORED'].includes(inv.status));
    if (ineligible) {
      return void res.status(409).json({ error: `Invoice ${ineligible.id} is already ${ineligible.status}.` });
    }
  }

  const id = 'fct-' + crypto.randomUUID();
  const computedSum = matchedInvoices.reduce((s, inv) => s + Number(inv.amount || 0), 0);
  const totalInvoiced = matchedInvoices.length > 0 ? computedSum : Number(b.totalInvoiced || 0);
  const advPct = Number(b.advanceRatePercent ?? 95);
  const feePct = Number(b.factoringFeePercent ?? 2.25);
  const advanceAmount = Number(((totalInvoiced * advPct) / 100).toFixed(2));
  const reserveEscrow = Number((totalInvoiced - advanceAmount).toFixed(2));
  const factoringFeeAmount = Number(((totalInvoiced * feePct) / 100).toFixed(2));
  const netFundedAmount = Number((advanceAmount - factoringFeeAmount).toFixed(2));
  const scheduleNumber = b.scheduleNumber || `FCT-${Date.now().toString().slice(-5)}`;

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO factoring_schedules (
        id, carrier_id, schedule_number, factoring_company, submission_date, invoice_count,
        total_invoiced, advance_rate_percent, advance_amount, reserve_escrow, factoring_fee_percent,
        factoring_fee_amount, net_funded_amount, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED')
    `).run(
      id,
      carrierId,
      scheduleNumber,
      b.factoringCompany || 'Factoring Partner',
      b.submissionDate || new Date().toISOString().split('T')[0],
      matchedInvoices.length > 0 ? matchedInvoices.length : Number(b.invoiceCount || 1),
      totalInvoiced,
      advPct,
      advanceAmount,
      reserveEscrow,
      feePct,
      factoringFeeAmount,
      netFundedAmount
    );

    const linkInv = db.prepare(
      "UPDATE invoices SET status = 'FACTORING_PENDING', factoring_schedule_id = ? WHERE id = ? AND carrier_id = ?"
    );
    for (const inv of matchedInvoices) {
      linkInv.run(id, inv.id, carrierId);
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }

  res.status(201).json({ id, scheduleNumber, linkedInvoices: matchedInvoices.length });
});

operationsRouter.patch('/factoring/:id/status', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { status } = req.body as { status?: 'SUBMITTED' | 'FUNDED' | 'RECONCILED' };
  if (!status || !['SUBMITTED', 'FUNDED', 'RECONCILED'].includes(status)) {
    return void res.status(400).json({ error: 'Valid factoring status (SUBMITTED, FUNDED, RECONCILED) is required.' });
  }

  const today = new Date().toISOString().split('T')[0];
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = db
      .prepare('UPDATE factoring_schedules SET status = ?, funded_date = COALESCE(funded_date, ?) WHERE id = ? AND carrier_id = ?')
      .run(status, status === 'FUNDED' || status === 'RECONCILED' ? today : null, req.params.id, carrierId);
    if (result.changes === 0) {
      db.exec('ROLLBACK');
      return void res.status(404).json({ error: 'Factoring schedule not found.' });
    }
    if (status === 'FUNDED' || status === 'RECONCILED') {
      db.prepare("UPDATE invoices SET status = 'PAID', payment_date = ? WHERE factoring_schedule_id = ? AND carrier_id = ?").run(
        today,
        req.params.id,
        carrierId
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
  res.json({ ok: true, status });
});

// INSURANCE
operationsRouter.post('/insurance', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const id = 'ins-' + crypto.randomUUID();
  const annual = Number(b.annualPremium || 0);
  db.prepare(`
    INSERT INTO insurance_policies (
      id, carrier_id, policy_type, title, provider_name, policy_number, coverage_limit,
      annual_premium, monthly_payment, effective_date, expiration_date, days_remaining, status, contact_phone
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    b.policyType || 'AUTO_LIABILITY',
    b.title || 'Commercial Policy',
    b.providerName || '',
    b.policyNumber || '',
    Number(b.coverageLimit || 1000000),
    annual,
    Number((annual / 12).toFixed(2)),
    b.effectiveDate || new Date().toISOString().split('T')[0],
    b.expirationDate || new Date(Date.now() + 365 * 86400_000).toISOString().split('T')[0],
    daysBetweenToday(b.expirationDate || ''),
    b.status || 'ACTIVE',
    b.contactPhone || ''
  );
  res.status(201).json({ id });
});

// BROKERS (atomic HP-BRK-0001)
operationsRouter.post('/brokers', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  if (!b.companyName?.trim()) return void res.status(400).json({ error: 'Broker company name is required.' });
  const id = 'brk-' + crypto.randomUUID();
  const brokerNumber = nextSequenceId(carrierId, 'HP-BRK');
  db.prepare(`
    INSERT INTO brokers (
      id, carrier_id, broker_number, company_name, contact_person, phone, email, mc_number,
      credit_rating, days_to_pay, credit_limit, internal_notes, is_quick_pay_available, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    carrierId,
    brokerNumber,
    b.companyName.trim(),
    b.contactPerson || '',
    b.phone || '',
    b.email || '',
    b.mcNumber || '',
    b.creditRating || 'A',
    Number(b.daysToPay || 30),
    Number(b.creditLimit || 50000),
    b.internalNotes || '',
    b.isQuickPayAvailable ? 1 : 0,
    b.status || 'APPROVED'
  );
  res.status(201).json({ id, brokerNumber });
});

operationsRouter.put('/brokers/:id', requireRoles('OWNER', 'DISPATCHER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const b = req.body as Record<string, any>;
  const result = db
    .prepare(`
      UPDATE brokers SET company_name = ?, contact_person = ?, phone = ?, email = ?, mc_number = ?,
      credit_rating = ?, days_to_pay = ?, credit_limit = ?, internal_notes = ?, is_quick_pay_available = ?, status = ?
      WHERE id = ? AND carrier_id = ?
    `)
    .run(
      b.companyName,
      b.contactPerson || '',
      b.phone || '',
      b.email || '',
      b.mcNumber || '',
      b.creditRating || 'A',
      Number(b.daysToPay || 30),
      Number(b.creditLimit || 50000),
      b.internalNotes || '',
      b.isQuickPayAvailable ? 1 : 0,
      b.status || 'APPROVED',
      req.params.id,
      carrierId
    );
  if (result.changes === 0) return void res.status(404).json({ error: 'Broker not found.' });
  res.json({ ok: true });
});

// QUICKBOOKS ONLINE INTEGRATION & DUPLICATE-SAFE SYNC LOGGING
function getQuickBooksConfigStatus() {
  const clientId = process.env.QUICKBOOKS_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.QUICKBOOKS_CLIENT_SECRET?.trim() || '';
  const configured = clientId.length >= 10 && clientSecret.length >= 10 && !/^\d+$/.test(clientId);
  return {
    configured,
    missingKeys: [
      ...(clientId.length >= 10 && !/^\d+$/.test(clientId) ? [] : ['QUICKBOOKS_CLIENT_ID']),
      ...(clientSecret.length >= 10 && !/^\d+$/.test(clientSecret) ? [] : ['QUICKBOOKS_CLIENT_SECRET']),
    ],
  };
}

operationsRouter.get('/quickbooks/status', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const qb = getQuickBooksConfigStatus();
  const logs = db
    .prepare('SELECT id, sync_date, category, record_count, status, details FROM quickbooks_sync_logs WHERE carrier_id = ? ORDER BY sync_date DESC LIMIT 25')
    .all(carrierId)
    .map((q: any) => ({
      id: q.id,
      syncDate: q.sync_date,
      category: q.category,
      recordCount: Number(q.record_count),
      status: q.status,
      details: q.details,
    }));
  res.json({ ...qb, logs });
});

operationsRouter.post('/quickbooks/connect', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const qb = getQuickBooksConfigStatus();
  if (!qb.configured) {
    res.status(503).json({
      configured: false,
      missingKeys: qb.missingKeys,
      error: 'QuickBooks Online OAuth 2.0 is not configured on this server. Set QUICKBOOKS_CLIENT_ID and QUICKBOOKS_CLIENT_SECRET to connect.',
    });
    return;
  }
  const appUrl = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
  const state = crypto.randomBytes(16).toString('hex');
  const authUrl = `https://appcenter.intuit.com/connect/oauth2?client_id=${encodeURIComponent(
    process.env.QUICKBOOKS_CLIENT_ID!.trim()
  )}&response_type=code&scope=com.intuit.quickbooks.accounting&redirect_uri=${encodeURIComponent(
    `${appUrl}/api/quickbooks/callback`
  )}&state=${state}`;
  res.json({ configured: true, authUrl });
});

operationsRouter.post('/quickbooks/sync-invoices', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const qb = getQuickBooksConfigStatus();
  const invoices = db.prepare('SELECT id, invoice_number FROM invoices WHERE carrier_id = ?').all(carrierId) as Array<{
    id: string;
    invoice_number: string;
  }>;
  const priorLogs = db
    .prepare("SELECT synced_ids_json FROM quickbooks_sync_logs WHERE carrier_id = ? AND category = 'REVENUE' AND status = 'SUCCESS'")
    .all(carrierId) as Array<{ synced_ids_json: string }>;
  const alreadySynced = new Set<string>(priorLogs.flatMap((row) => safeJsonParse<string[]>(row.synced_ids_json, [])));
  const pending = invoices.filter((inv) => !alreadySynced.has(inv.id));

  if (!qb.configured) {
    const id = 'qb-' + crypto.randomUUID();
    const details = `QuickBooks sync requires ${qb.missingKeys.join(', ')}. ${pending.length} pending invoice(s) queued for CSV export.`;
    db.prepare(`
      INSERT INTO quickbooks_sync_logs (id, carrier_id, sync_date, category, record_count, status, details, synced_ids_json)
      VALUES (?, ?, ?, 'REVENUE', ?, 'ERROR', ?, '[]')
    `).run(id, carrierId, new Date().toISOString(), pending.length, details);
    res.status(503).json({
      configured: false,
      missingKeys: qb.missingKeys,
      pendingCount: pending.length,
      error: details,
    });
    return;
  }

  if (pending.length === 0) {
    res.json({ ok: true, syncedCount: 0, message: 'All invoices have already been synced (duplicate prevention active).' });
    return;
  }

  const id = 'qb-' + crypto.randomUUID();
  db.prepare(`
    INSERT INTO quickbooks_sync_logs (id, carrier_id, sync_date, category, record_count, status, details, synced_ids_json)
    VALUES (?, ?, ?, 'REVENUE', ?, 'SUCCESS', ?, ?)
  `).run(
    id,
    carrierId,
    new Date().toISOString(),
    pending.length,
    `Prepared ${pending.length} invoice(s) for QuickBooks GL sync`,
    JSON.stringify(pending.map((p) => p.id))
  );
  res.json({ ok: true, syncedCount: pending.length });
});

operationsRouter.post('/quickbooks/sync-expenses', requireRoles('OWNER', 'STAFF', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const qb = getQuickBooksConfigStatus();
  const fuelRows = db.prepare('SELECT id FROM fuel_records WHERE carrier_id = ?').all(carrierId) as Array<{ id: string }>;
  const expRows = db.prepare('SELECT id FROM expenses WHERE carrier_id = ?').all(carrierId) as Array<{ id: string }>;
  const allExpenseIds = [...fuelRows.map((f) => f.id), ...expRows.map((e) => e.id)];
  const priorLogs = db
    .prepare("SELECT synced_ids_json FROM quickbooks_sync_logs WHERE carrier_id = ? AND category = 'EXPENSES' AND status = 'SUCCESS'")
    .all(carrierId) as Array<{ synced_ids_json: string }>;
  const alreadySynced = new Set<string>(priorLogs.flatMap((row) => safeJsonParse<string[]>(row.synced_ids_json, [])));
  const pending = allExpenseIds.filter((eid) => !alreadySynced.has(eid));

  if (!qb.configured) {
    const id = 'qb-' + crypto.randomUUID();
    const details = `QuickBooks sync requires ${qb.missingKeys.join(', ')}. ${pending.length} expense/fuel record(s) available via CSV export.`;
    db.prepare(`
      INSERT INTO quickbooks_sync_logs (id, carrier_id, sync_date, category, record_count, status, details, synced_ids_json)
      VALUES (?, ?, ?, 'EXPENSES', ?, 'ERROR', ?, '[]')
    `).run(id, carrierId, new Date().toISOString(), pending.length, details);
    res.status(503).json({
      configured: false,
      missingKeys: qb.missingKeys,
      pendingCount: pending.length,
      error: details,
    });
    return;
  }

  if (pending.length === 0) {
    res.json({ ok: true, syncedCount: 0, message: 'All fuel & expense records already synced (duplicate prevention active).' });
    return;
  }

  const id = 'qb-' + crypto.randomUUID();
  db.prepare(`
    INSERT INTO quickbooks_sync_logs (id, carrier_id, sync_date, category, record_count, status, details, synced_ids_json)
    VALUES (?, ?, ?, 'EXPENSES', ?, 'SUCCESS', ?, ?)
  `).run(
    id,
    carrierId,
    new Date().toISOString(),
    pending.length,
    `Prepared ${pending.length} fuel & road expense record(s) for QuickBooks GL sync`,
    JSON.stringify(pending)
  );
  res.json({ ok: true, syncedCount: pending.length });
});

// MESSAGES
operationsRouter.post('/messages', (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) return void res.status(400).json({ error: 'Carrier workspace required.' });
  const { content, recipientId, loadId } = req.body as { content?: string; recipientId?: string; loadId?: string };
  if (!content?.trim()) return void res.status(400).json({ error: 'Message content is required.' });
  const id = 'msg-' + crypto.randomUUID();
  db.prepare(`
    INSERT INTO messages (id, carrier_id, sender_id, sender_name, sender_role, recipient_id, content, timestamp, load_id, read)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    id,
    carrierId,
    req.authUser!.id,
    req.authUser!.name,
    req.authUser!.role === 'DRIVER' ? 'DRIVER' : req.authUser!.role === 'DISPATCHER' ? 'DISPATCHER' : 'ADMIN',
    recipientId || 'ALL',
    content.trim(),
    new Date().toISOString(),
    loadId || null
  );
  res.status(201).json({ id });
});
