-- ============================================================
-- MUNOLINK ADMIN — COMPANY OPS — TEMP TEST DATA
-- Run AFTER _temp_company_ops_setup.sql.
-- Safe to re-run: fixed IDs + ON CONFLICT DO NOTHING.
-- Currency used for the sample money values: UGX.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- Partners
-- ------------------------------------------------------------
INSERT INTO public.company_partners
  (id, name, contact_person, email, phone, partner_type, stake_percent, commission_percent, status, notes)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'Kampala Fresh Supplies', 'Grace Nakato', 'grace@kampalafresh.example', '+256700111222', 'supplier', NULL, 5, 'active', 'Packaging and event supplies. Net 14 days.'),
  ('10000000-0000-4000-8000-000000000002', 'BrightAds Media', 'Peter Ssentongo', 'peter@brightads.example', '+256700333444', 'marketing', NULL, 10, 'active', 'Runs paid social campaigns on a monthly retainer.'),
  ('10000000-0000-4000-8000-000000000003', 'Rift Logistics', 'Sarah Auma', 'sarah@riftlogistics.example', '+256700555666', 'logistics', NULL, 7.5, 'active', 'Last-mile delivery around Kampala.'),
  ('10000000-0000-4000-8000-000000000004', 'Legacy Holdings', 'Moses Kigongo', 'moses@legacyholdings.example', '+256700777888', 'investor', 15, NULL, 'active', 'Seed investor, quarterly reporting required.'),
  ('10000000-0000-4000-8000-000000000005', 'Ntinda Print Works', 'Joan Nabbosa', 'joan@ntindaprint.example', '+256700999000', 'partner', NULL, 4, 'paused', 'Banners and flyers. Paused while pricing is renegotiated.'),
  ('10000000-0000-4000-8000-000000000006', 'Old Town Couriers', 'Ali Hassan', 'ali@oldtown.example', '+256700121212', 'logistics', NULL, 6, 'ended', 'Contract ended last quarter.')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Staff payments
-- ------------------------------------------------------------
INSERT INTO public.staff_payments
  (id, staff_name, role, payment_type, period, amount, currency, status, method, paid_at, notes)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'Amina Kato', 'Operations lead', 'salary', to_char(current_date, 'YYYY-MM'), 2500000, 'UGX', 'paid', 'bank_transfer', now() - interval '3 days', 'December salary.'),
  ('20000000-0000-4000-8000-000000000002', 'Brian Okello', 'Driver', 'salary', to_char(current_date, 'YYYY-MM'), 900000, 'UGX', 'pending', 'cash', NULL, 'Awaiting cash payout.'),
  ('20000000-0000-4000-8000-000000000003', 'Cathy Namusoke', 'Sales', 'commission', to_char(current_date, 'YYYY-MM'), 450000, 'UGX', 'paid', 'mobile_money', now() - interval '2 days', '10% of closed deals.'),
  ('20000000-0000-4000-8000-000000000004', 'David Ssem', 'Marketing', 'bonus', to_char(current_date, 'YYYY-MM'), 300000, 'UGX', 'pending', 'bank_transfer', NULL, 'Campaign performance bonus.'),
  ('20000000-0000-4000-8000-000000000005', 'Esther Achieng', 'Support', 'salary', to_char(current_date - interval '1 month', 'YYYY-MM'), 800000, 'UGX', 'paid', 'bank_transfer', date_trunc('month', now()) - interval '10 days', 'Previous month salary.'),
  ('20000000-0000-4000-8000-000000000006', 'Frank Mwangi', 'Developer', 'allowance', to_char(current_date, 'YYYY-MM'), 250000, 'UGX', 'paid', 'mobile_money', now() - interval '4 days', 'Internet and data allowance.'),
  ('20000000-0000-4000-8000-000000000007', 'Grace Nakato', 'Finance', 'salary', to_char(current_date - interval '1 month', 'YYYY-MM'), 1200000, 'UGX', 'paid', 'bank_transfer', date_trunc('month', now()) - interval '9 days', 'Previous month salary.'),
  ('20000000-0000-4000-8000-000000000008', 'Henry Tumusiime', 'Intern', 'allowance', to_char(current_date, 'YYYY-MM'), 150000, 'UGX', 'cancelled', 'cash', NULL, 'Intern left before payout.')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Expenses (marketing, transport, rent, utilities…)
-- ------------------------------------------------------------
INSERT INTO public.company_expenses
  (id, title, category, amount, currency, expense_date, vendor, payment_method, status, reference, notes)
VALUES
  ('30000000-0000-4000-8000-000000000001', 'Facebook & Instagram ads', 'marketing', 350000, 'UGX', current_date - 2, 'Meta', 'mobile_money', 'paid', 'ADS-DEC-01', 'December awareness campaign.'),
  ('30000000-0000-4000-8000-000000000002', 'Google search ads', 'marketing', 200000, 'UGX', current_date - 5, 'Google', 'bank_transfer', 'paid', 'ADS-DEC-02', 'Lead generation keywords.'),
  ('30000000-0000-4000-8000-000000000003', 'Boda transport for deliveries', 'transport', 45000, 'UGX', current_date - 1, 'Boda riders', 'cash', 'recorded', 'TRP-112', 'Same-day order drops.'),
  ('30000000-0000-4000-8000-000000000004', 'Fuel for delivery van', 'transport', 180000, 'UGX', current_date - 3, 'Shell', 'cash', 'recorded', 'TRP-113', 'Two full tanks.'),
  ('30000000-0000-4000-8000-000000000005', 'Office rent — December', 'rent', 1200000, 'UGX', date_trunc('month', current_date)::date, 'Ntinda landlord', 'bank_transfer', 'paid', 'RENT-DEC', 'Monthly office rent.'),
  ('30000000-0000-4000-8000-000000000006', 'Electricity bill', 'utilities', 130000, 'UGX', current_date - 4, 'UMEME', 'mobile_money', 'recorded', 'UTL-778', 'Office power.'),
  ('30000000-0000-4000-8000-000000000007', 'Internet subscription', 'utilities', 220000, 'UGX', current_date - 6, 'FastNet ISP', 'bank_transfer', 'paid', 'UTL-779', 'Business fibre plan.'),
  ('30000000-0000-4000-8000-000000000008', 'Printer paper & toner', 'supplies', 85000, 'UGX', current_date - 7, 'Ntinda Stationery', 'cash', 'recorded', 'SUP-031', 'Office restock.'),
  ('30000000-0000-4000-8000-000000000009', 'Laptop repair', 'equipment', 320000, 'UGX', current_date - 8, 'TechFix Uganda', 'cash', 'paid', 'EQP-014', 'Screen replacement.'),
  ('30000000-0000-4000-8000-00000000000a', 'Staff lunch', 'other', 75000, 'UGX', current_date - 2, 'Cafe Javas', 'cash', 'reimbursed', 'MSC-009', 'Team meeting lunch.'),
  ('30000000-0000-4000-8000-00000000000b', 'Facebook ads — previous month', 'marketing', 300000, 'UGX', date_trunc('month', current_date)::date - 8, 'Meta', 'bank_transfer', 'paid', 'ADS-NOV-03', 'November campaign.'),
  ('30000000-0000-4000-8000-00000000000c', 'Community event sponsorship', 'marketing', 500000, 'UGX', current_date + 7, 'Kampala Events', 'bank_transfer', 'planned', 'ADS-DEC-04', 'Sponsorship package, not paid yet.'),
  ('30000000-0000-4000-8000-00000000000d', 'Duplicate mobile money entry', 'other', 50000, 'UGX', current_date - 9, 'MTN', 'mobile_money', 'cancelled', 'DUP-001', 'Cancelled duplicate.')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Inventory items
-- ------------------------------------------------------------
INSERT INTO public.inventory_items
  (id, name, sku, category, unit, quantity, reorder_level, unit_cost, currency, location, supplier, status, notes)
VALUES
  ('40000000-0000-4000-8000-000000000001', 'Branded T-shirts', 'TSH-001', 'Apparel', 'pcs', 120, 30, 15000, 'UGX', 'Main store', 'Kampala Fresh Supplies', 'active', 'Event and staff branded shirts.'),
  ('40000000-0000-4000-8000-000000000002', 'Branded caps', 'CAP-002', 'Apparel', 'pcs', 25, 40, 8000, 'UGX', 'Main store', 'Kampala Fresh Supplies', 'active', 'Low stock — reorder soon.'),
  ('40000000-0000-4000-8000-000000000003', 'A4 printing paper', 'PAP-A4', 'Supplies', 'ream', 8, 10, 12000, 'UGX', 'Admin office', 'Ntinda Stationery', 'active', 'Below reorder level.'),
  ('40000000-0000-4000-8000-000000000004', 'Toner cartridge', 'TON-01', 'Supplies', 'pcs', 4, 2, 180000, 'UGX', 'Admin office', 'Ntinda Stationery', 'active', 'For the main office printer.'),
  ('40000000-0000-4000-8000-000000000005', 'Delivery boxes', 'BOX-M', 'Packaging', 'pcs', 300, 100, 2500, 'UGX', 'Warehouse', 'Kampala Fresh Supplies', 'active', 'Medium shipping boxes.'),
  ('40000000-0000-4000-8000-000000000006', 'Promo banners', 'BAN-01', 'Marketing', 'pcs', 0, 5, 45000, 'UGX', 'Main store', 'Ntinda Print Works', 'active', 'Out of stock.'),
  ('40000000-0000-4000-8000-000000000007', 'Old flyers', 'FLY-01', 'Marketing', 'pcs', 0, 0, 1000, 'UGX', 'Warehouse', 'Ntinda Print Works', 'discontinued', 'Old design, no longer used.')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Inventory movements (history / audit trail)
-- ------------------------------------------------------------
INSERT INTO public.inventory_movements
  (id, item_id, movement_type, quantity, note)
VALUES
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'in', 150, 'Initial stock delivery'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'out', 30, 'Event giveaway'),
  ('50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', 'in', 50, 'New caps order'),
  ('50000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000002', 'out', 25, 'Staff uniforms'),
  ('50000000-0000-4000-8000-000000000005', '40000000-0000-4000-8000-000000000003', 'out', 2, 'Printing for a client'),
  ('50000000-0000-4000-8000-000000000006', '40000000-0000-4000-8000-000000000004', 'in', 5, 'Toner restock')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Company properties / assets
-- ------------------------------------------------------------
INSERT INTO public.company_properties
  (id, name, property_type, location, value, currency, status, acquisition_date, custodian, notes)
VALUES
  ('60000000-0000-4000-8000-000000000001', 'Head office', 'office', 'Ntinda, Kampala', 450000000, 'UGX', 'active', '2023-05-01', 'Amina Kato', 'Main operations office.'),
  ('60000000-0000-4000-8000-000000000002', 'Delivery van', 'vehicle', 'Toyota Hiace · UBH 123A', 85000000, 'UGX', 'active', '2022-09-15', 'Brian Okello', 'Used for deliveries.'),
  ('60000000-0000-4000-8000-000000000003', 'Central warehouse', 'other', 'Kawempe, Kampala', 180000000, 'UGX', 'active', '2023-01-10', 'Amina Kato', 'Stock storage.'),
  ('60000000-0000-4000-8000-000000000004', 'Plot in Entebbe', 'land', 'Entebbe', 120000000, 'UGX', 'active', '2021-06-01', 'Moses Kigongo', 'Reserved for future expansion.'),
  ('60000000-0000-4000-8000-000000000005', 'Office furniture set', 'equipment', 'Ntinda office', 25000000, 'UGX', 'maintenance', '2022-03-20', 'Amina Kato', 'Some chairs awaiting repair.'),
  ('60000000-0000-4000-8000-000000000006', 'Old delivery bike', 'vehicle', 'Sold to staff', 4000000, 'UGX', 'sold', '2020-08-12', NULL, 'Sold last year.')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Daily operations log
-- ------------------------------------------------------------
INSERT INTO public.ops_daily_logs
  (id, log_date, title, category, summary, staff, status)
VALUES
  ('70000000-0000-4000-8000-000000000001', current_date - 1, 'Follow up with BrightAds on campaign report', 'partners', 'Ask Peter for the December reach and leads report.', 'Amina Kato', 'open'),
  ('70000000-0000-4000-8000-000000000002', current_date - 1, 'Pay Brian December salary', 'finance', 'Cash payout pending approval.', 'Grace Nakato', 'in_progress'),
  ('70000000-0000-4000-8000-000000000003', current_date, 'Restock branded caps', 'stock', 'Only 25 caps left, reorder level is 40.', 'Amina Kato', 'open'),
  ('70000000-0000-4000-8000-000000000004', current_date - 2, 'Renew office internet subscription', 'general', 'FastNet renewal due this week.', 'Frank Mwangi', 'in_progress'),
  ('70000000-0000-4000-8000-000000000005', current_date - 3, 'Deliver T-shirts to event organizer', 'stock', 'Delivered 30 shirts to the community event team.', 'Brian Okello', 'done'),
  ('70000000-0000-4000-8000-000000000006', current_date - 2, 'Prepare staff payment schedule', 'finance', 'Confirm pending bonuses before payout day.', 'Grace Nakato', 'in_progress'),
  ('70000000-0000-4000-8000-000000000007', current_date - 1, 'Marketing push for new service', 'marketing', 'Coordinate the paid social campaign with BrightAds.', 'David Ssem', 'open'),
  ('70000000-0000-4000-8000-000000000008', current_date - 4, 'Fix printer in admin office', 'general', 'Waiting on the technician to come back with a part.', 'Amina Kato', 'blocked'),
  ('70000000-0000-4000-8000-000000000009', current_date - 5, 'Land title verification', 'property', 'Entebbe plot title checked and filed.', 'Moses Kigongo', 'done')
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ============================================================
-- OPTIONAL CLEANUP (run separately if you want to wipe test data)
-- ============================================================
-- BEGIN;
-- DELETE FROM public.inventory_movements WHERE id::text LIKE '50000000-%';
-- DELETE FROM public.inventory_items WHERE id::text LIKE '40000000-%';
-- DELETE FROM public.staff_payments WHERE id::text LIKE '20000000-%';
-- DELETE FROM public.company_expenses WHERE id::text LIKE '30000000-%';
-- DELETE FROM public.company_partners WHERE id::text LIKE '10000000-%';
-- DELETE FROM public.company_properties WHERE id::text LIKE '60000000-%';
-- DELETE FROM public.ops_daily_logs WHERE id::text LIKE '70000000-%';
-- COMMIT;
