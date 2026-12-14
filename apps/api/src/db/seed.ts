import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { closeDb, query, withTransaction } from './client.js';
import { runMigrations } from './migrate.js';
import { env } from '../config/env.js';

export const SEEDED_IDS = {
  users: {
    owner: '11111111-1111-4111-8111-111111111101',
    broker: '11111111-1111-4111-8111-111111111102',
    prospectiveTenant: '11111111-1111-4111-8111-111111111103',
    activeTenant: '11111111-1111-4111-8111-111111111104',
    facilityManager: '11111111-1111-4111-8111-111111111105',
    admin: '11111111-1111-4111-8111-111111111106',
  },
  properties: {
    aurelia: '22222222-2222-4222-8222-222222222201',
    veridian: '22222222-2222-4222-8222-222222222202',
    corridor: '22222222-2222-4222-8222-222222222203',
    meridian: '22222222-2222-4222-8222-222222222204',
  },
  units: {
    aurelia301: '33333333-3333-4333-8333-333333333301',
    aurelia402: '33333333-3333-4333-8333-333333333302',
    veridian101: '33333333-3333-4333-8333-333333333303',
    veridian204: '33333333-3333-4333-8333-333333333304',
    corridor501: '33333333-3333-4333-8333-333333333305',
    meridian701: '33333333-3333-4333-8333-333333333306',
  },
  listings: {
    aurelia402: '44444444-4444-4444-8444-444444444402',
    veridian101: '44444444-4444-4444-8444-444444444403',
    veridian204: '44444444-4444-4444-8444-444444444404',
    corridor501: '44444444-4444-4444-8444-444444444405',
    meridian701: '44444444-4444-4444-8444-444444444406',
  },
  leases: {
    activeAurelia301: '66666666-6666-4666-8666-666666666601',
  },
};

export async function seedDatabase(): Promise<void> {
  await runMigrations();

  const existing = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users');
  if (Number(existing.rows[0]?.count || 0) > 0) {
    return;
  }

  const hash = (pw: string) => bcrypt.hashSync(pw, 10);

  // Create sample physical files for protected document downloads
  fs.mkdirSync(env.storageLocalDir, { recursive: true });
  const leaseDocPath = path.join(env.storageLocalDir, 'lease-aurelia-301.txt');
  fs.writeFileSync(
    leaseDocPath,
    [
      'PROPERTYSPHERE RESIDENTIAL LEASE AGREEMENT (SANDBOX RECORD)',
      'Property: The Aurelia Residences, Unit 301, Indiranagar, Bengaluru',
      'Landlord:Vikramaditya Mehta | Tenant: Ananya Deshmukh',
      'Term: 2026-07-01 to 2027-06-30 | Monthly Rent: INR 68,000 | Deposit: INR 204,000',
      'Notice: Sandbox execution record for assessment verification.',
    ].join('\n'),
    'utf-8'
  );
  const inspectionDocPath = path.join(env.storageLocalDir, 'inspection-aurelia-301.txt');
  fs.writeFileSync(
    inspectionDocPath,
    'MOVE-IN CONDITION REPORT\nUnit 301 — All HVAC, plumbing, smart locks, and cabinetry verified intact.',
    'utf-8'
  );

  await withTransaction(async (tx) => {
    const users = [
      [SEEDED_IDS.users.owner, 'owner@propertysphere.io', hash('Owner#Sphere2026'), 'Vikramaditya Mehta', '+91-98450-11220', 'owner'],
      [SEEDED_IDS.users.broker, 'broker@propertysphere.io', hash('Broker#Sphere2026'), 'Rohan Kulkarni', '+91-98201-44310', 'broker'],
      [SEEDED_IDS.users.prospectiveTenant, 'prospect@propertysphere.io', hash('Prospect#Sphere2026'), 'Kabir Malhotra', '+91-99002-77812', 'prospective_tenant'],
      [SEEDED_IDS.users.activeTenant, 'tenant@propertysphere.io', hash('Tenant#Sphere2026'), 'Ananya Deshmukh', '+91-97411-55093', 'active_tenant'],
      [SEEDED_IDS.users.facilityManager, 'facility@propertysphere.io', hash('Facility#Sphere2026'), 'Suresh Nair', '+91-98860-33219', 'facility_manager'],
      [SEEDED_IDS.users.admin, 'admin@propertysphere.io', hash('Admin#Sphere2026'), 'Meera Krishnan', '+91-98111-90001', 'admin'],
    ];

    for (const u of users) {
      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name, phone, role)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        u
      );
    }

    const properties = [
      [
        SEEDED_IDS.properties.aurelia,
        SEEDED_IDS.users.owner,
        SEEDED_IDS.users.broker,
        SEEDED_IDS.users.facilityManager,
        'The Aurelia Residences',
        'the-aurelia-residences-indiranagar',
        'apartment_complex',
        '100 Feet Road, HAL 2nd Stage',
        'Indiranagar',
        'Bengaluru',
        'Karnataka',
        '560038',
        12.9784,
        77.6408,
        2023,
        8,
        JSON.stringify(['Concierge', 'EV Charging', 'Rooftop Lounge', 'Fitness Studio', '24x7 Security', 'Power Backup']),
        JSON.stringify(['/images/prop-aurelia.jpg', '/images/prop-interior.jpg']),
        'Architectural mid-rise residences featuring cross-ventilated corner layouts, acoustic glazing, private landscaped decks, and EV-ready basement bays in the heart of Indiranagar.',
        46000000,
      ],
      [
        SEEDED_IDS.properties.veridian,
        SEEDED_IDS.users.owner,
        SEEDED_IDS.users.broker,
        SEEDED_IDS.users.facilityManager,
        'Veridian Courtyard Villas',
        'veridian-courtyard-villas-sadashivanagar',
        'villa',
        '14 Sankey Tank Promenade',
        'Sadashivanagar',
        'Bengaluru',
        'Karnataka',
        '560080',
        13.0068,
        77.5813,
        2022,
        3,
        JSON.stringify(['Private Garden', 'Solar Microgrid', 'Smart Locks', 'Concierge', 'Covered Parking']),
        JSON.stringify(['/images/prop-veridian.jpg', '/images/prop-interior.jpg']),
        'Low-density stone-and-timber courtyard homes steps from Sankey Tank, engineered with rainwater harvesting, private terraces, and dedicated service quarters.',
        62000000,
      ],
      [
        SEEDED_IDS.properties.corridor,
        SEEDED_IDS.users.owner,
        SEEDED_IDS.users.broker,
        SEEDED_IDS.users.facilityManager,
        'Bandra Crest Seafront',
        'bandra-crest-seafront-mumbai',
        'penthouse',
        '28 Pali Hill Terrace',
        'Bandra West',
        'Mumbai',
        'Maharashtra',
        '400050',
        19.0596,
        72.8295,
        2024,
        18,
        JSON.stringify(['Infinity Pool', 'Concierge', 'Valet Parking', 'Private Lift', 'Sea View', 'Gym']),
        JSON.stringify(['/images/prop-bandra.jpg', '/images/prop-interior.jpg']),
        'Full-floor coastal sky residences overlooking the Arabian Sea with floor-to-ceiling low-iron glass, Italian travertine finishes, and biometric elevator lobbies.',
        98000000,
      ],
      [
        SEEDED_IDS.properties.meridian,
        SEEDED_IDS.users.owner,
        SEEDED_IDS.users.broker,
        SEEDED_IDS.users.facilityManager,
        'Meridian Loft Collective',
        'meridian-loft-collective-koregaon',
        'studio_loft',
        '7 Lane North, Koregaon Park',
        'Koregaon Park',
        'Pune',
        'Maharashtra',
        '411001',
        18.5362,
        73.894,
        2021,
        6,
        JSON.stringify(['Coworking Atrium', 'Fiber Internet', 'EV Charging', 'Gym', 'Pet Friendly']),
        JSON.stringify(['/images/prop-meridian.jpg', '/images/prop-interior.jpg']),
        'Double-height design lofts crafted for founders, consultants, and remote executives, anchored by an acoustic coworking atrium and shaded banyan courtyard.',
        29000000,
      ],
    ];

    for (const p of properties) {
      await tx.query(
        `INSERT INTO properties (
           id, owner_id, broker_id, facility_manager_id, title, slug, property_type,
           address_line, neighborhood, city, state, postal_code, latitude, longitude,
           year_built, total_floors, amenities, image_urls, description, valuation_estimate
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18::jsonb,$19,$20)`,
        p
      );
    }

    const units = [
      [SEEDED_IDS.units.aurelia301, SEEDED_IDS.properties.aurelia, '301', 3, 2, 2.0, 1420, 68000, 204000, 'semi_furnished', 'occupied', JSON.stringify(['Corner Balcony', 'Modular Kitchen', 'Home Office Nook'])],
      [SEEDED_IDS.units.aurelia402, SEEDED_IDS.properties.aurelia, '402', 4, 3, 3.0, 1890, 88000, 264000, 'fully_furnished', 'vacant', JSON.stringify(['Wrap-around Terrace', 'Dedicated EV Bay', 'Acoustic Glass'])],
      [SEEDED_IDS.units.veridian101, SEEDED_IDS.properties.veridian, 'V-01', 1, 4, 4.5, 3100, 145000, 435000, 'semi_furnished', 'vacant', JSON.stringify(['Private Plunge Pool', 'Courtyard Deck', 'Staff Suite'])],
      [SEEDED_IDS.units.veridian204, SEEDED_IDS.properties.veridian, 'V-04', 2, 3, 3.5, 2450, 118000, 354000, 'fully_furnished', 'vacant', JSON.stringify(['Sky Atrium', 'Solar Backup', '2 Covered Bays'])],
      [SEEDED_IDS.units.corridor501, SEEDED_IDS.properties.corridor, 'PH-16', 16, 4, 4.5, 3450, 245000, 735000, 'fully_furnished', 'vacant', JSON.stringify(['Private Elevator', 'Ocean Deck', 'Wine Cellar'])],
      [SEEDED_IDS.units.meridian701, SEEDED_IDS.properties.meridian, 'L-701', 7, 1, 1.5, 980, 42000, 126000, 'fully_furnished', 'vacant', JSON.stringify(['Mezzanine Sleep Deck', '1Gbps Fiber', 'Banyan View'])],
    ];

    for (const u of units) {
      await tx.query(
        `INSERT INTO units (
           id, property_id, unit_number, floor, bedrooms, bathrooms, area_sqft,
           monthly_rent, security_deposit, furnishing, occupancy_status, features
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
        u
      );
    }

    const listings = [
      [SEEDED_IDS.listings.aurelia402, SEEDED_IDS.units.aurelia402, SEEDED_IDS.properties.aurelia, SEEDED_IDS.users.broker, 'Sunlit 3BHK Corner Residence with Wrap-Around Terrace', 'Turnkey furnished suite on the 4th floor with acoustic glazing, EV charging bay, and 24-hour concierge access.', 88000, 264000, '2026-12-20', 12, 'active'],
      [SEEDED_IDS.listings.veridian101, SEEDED_IDS.units.veridian101, SEEDED_IDS.properties.veridian, SEEDED_IDS.users.broker, 'Private Courtyard 4BHK Villa Facing Sankey Tank', 'Independent garden residence with plunge pool, solar backup, and serene tree-lined frontage.', 145000, 435000, '2026-12-18', 12, 'active'],
      [SEEDED_IDS.listings.veridian204, SEEDED_IDS.units.veridian204, SEEDED_IDS.properties.veridian, SEEDED_IDS.users.owner, 'Bespoke 3BHK Sky-Atrium Townhome in Sadashivanagar', 'Fully furnished executive residence with double-height living gallery and dual EV parking.', 118000, 354000, '2027-01-01', 11, 'active'],
      [SEEDED_IDS.listings.corridor501, SEEDED_IDS.units.corridor501, SEEDED_IDS.properties.corridor, SEEDED_IDS.users.broker, 'Pali Hill Seafront 4BHK Penthouse with Private Lift', 'Panoramic Arabian Sea views, travertine gallery, private sunset deck, and valet concierge.', 245000, 735000, '2027-01-05', 24, 'active'],
      [SEEDED_IDS.listings.meridian701, SEEDED_IDS.units.meridian701, SEEDED_IDS.properties.meridian, SEEDED_IDS.users.broker, 'Double-Height Design Loft in Koregaon Park', 'Architectural mezzanine loft with dedicated fiber internet, acoustic study, and coworking atrium access.', 42000, 126000, '2026-12-15', 11, 'active'],
    ];

    for (const l of listings) {
      await tx.query(
        `INSERT INTO listings (
           id, unit_id, property_id, created_by, headline, summary,
           asking_rent, deposit_amount, available_from, min_lease_months, status, published_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())`,
        l
      );
      await tx.query(
        `INSERT INTO listing_history (id, listing_id, changed_by, previous_status, new_status, previous_rent, new_rent, reason)
         VALUES (gen_random_uuid(), $1, $2, NULL, 'active', NULL, $3, 'Initial listing publication')`,
        [l[0], l[3], l[6]]
      );
    }

    // Active lease for Ananya Deshmukh on Aurelia Unit 301
    await tx.query(
      `INSERT INTO leases (
         id, unit_id, property_id, tenant_id, owner_id, start_date, end_date,
         monthly_rent, security_deposit, rent_due_day, late_fee_amount, status,
         signed_by_tenant_at, signed_by_owner_at, activated_at
       ) VALUES ($1,$2,$3,$4,$5,'2026-07-01','2027-06-30',68000,204000,5,1000,'active',NOW(),NOW(),NOW())`,
      [
        SEEDED_IDS.leases.activeAurelia301,
        SEEDED_IDS.units.aurelia301,
        SEEDED_IDS.properties.aurelia,
        SEEDED_IDS.users.activeTenant,
        SEEDED_IDS.users.owner,
      ]
    );

    await tx.query(
      `INSERT INTO lease_occupants (id, lease_id, full_name, relationship, is_primary)
       VALUES ('77777777-7777-4777-8777-777777777701', $1, 'Ananya Deshmukh', 'Primary Lessee', true)`,
      [SEEDED_IDS.leases.activeAurelia301]
    );

    // Deposit held for active lease
    const depId = '88888888-8888-4888-8888-888888888801';
    await tx.query(
      `INSERT INTO deposits (id, lease_id, tenant_id, held_amount, deducted_amount, refunded_amount, status)
       VALUES ($1, $2, $3, 204000, 0, 0, 'held')`,
      [depId, SEEDED_IDS.leases.activeAurelia301, SEEDED_IDS.users.activeTenant]
    );
    await tx.query(
      `INSERT INTO deposit_transactions (id, deposit_id, tx_type, amount, reason, created_by)
       VALUES ('88888888-8888-4888-8888-888888888802', $1, 'collected', 204000, 'Move-in security deposit escrow receipt', $2)`,
      [depId, SEEDED_IDS.users.owner]
    );

    // Rent schedules: Oct paid, Nov overdue (demonstrates arrears analytics + live payment), Dec due, Jan upcoming
    const rentSchedules = [
      ['99999999-9999-4999-8999-999999999901', '2026-10', '2026-10-05', 68000, 0, 68000, 'paid'],
      ['99999999-9999-4999-8999-999999999902', '2026-11', '2026-11-05', 68000, 1000, 0, 'overdue'],
      ['99999999-9999-4999-8999-999999999903', '2026-12', '2026-12-05', 68000, 0, 0, 'due'],
      ['99999999-9999-4999-8999-999999999904', '2027-01', '2027-01-05', 68000, 0, 0, 'upcoming'],
    ];

    for (const r of rentSchedules) {
      await tx.query(
        `INSERT INTO rent_schedules (id, lease_id, unit_id, tenant_id, billing_period, due_date, amount_due, late_fee, amount_paid, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [r[0], SEEDED_IDS.leases.activeAurelia301, SEEDED_IDS.units.aurelia301, SEEDED_IDS.users.activeTenant, r[1], r[2], r[3], r[4], r[5], r[6]]
      );
    }

    await tx.query(
      `INSERT INTO payments (id, rent_schedule_id, lease_id, tenant_id, idempotency_key, amount, payment_type, provider, provider_reference, status, paid_at)
       VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '99999999-9999-4999-8999-999999999901', $1, $2, 'seed-pay-oct-2026', 68000, 'rent', 'sandbox_pay', 'sp_tx_oct_2026', 'succeeded', '2026-10-04T10:15:00Z')`,
      [SEEDED_IDS.leases.activeAurelia301, SEEDED_IDS.users.activeTenant]
    );

    // Inquiries, Site Visits, Applications for Prospect Kabir Malhotra
    await tx.query(
      `INSERT INTO inquiries (id, listing_id, unit_id, property_id, prospect_id, prospect_name, prospect_email, prospect_phone, message, preferred_move_in, status, assigned_broker_id)
       VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', $1, $2, $3, $4, 'Kabir Malhotra', 'prospect@propertysphere.io', '+91-99002-77812', 'Interested in an 18-month corporate lease for Unit 402 with EV charging slot.', '2027-01-01', 'visit_scheduled', $5)`,
      [SEEDED_IDS.listings.aurelia402, SEEDED_IDS.units.aurelia402, SEEDED_IDS.properties.aurelia, SEEDED_IDS.users.prospectiveTenant, SEEDED_IDS.users.broker]
    );

    await tx.query(
      `INSERT INTO site_visits (id, listing_id, unit_id, property_id, prospect_id, broker_id, scheduled_at, status, feedback)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', $1, $2, $3, $4, $5, '2026-12-18T11:30:00Z', 'confirmed', 'Afternoon tour confirmed with concierge desk.')`,
      [SEEDED_IDS.listings.aurelia402, SEEDED_IDS.units.aurelia402, SEEDED_IDS.properties.aurelia, SEEDED_IDS.users.prospectiveTenant, SEEDED_IDS.users.broker]
    );

    await tx.query(
      `INSERT INTO applications (id, listing_id, unit_id, property_id, applicant_id, monthly_income, employer_name, occupants_count, desired_start_date, desired_term_months, notes, status)
       VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddd01', $1, $2, $3, $4, 340000, 'Athena Cloud Systems Pvt Ltd', 2, '2027-01-01', 12, 'Relocating from Delhi; employer letter ready.', 'under_review')`,
      [SEEDED_IDS.listings.aurelia402, SEEDED_IDS.units.aurelia402, SEEDED_IDS.properties.aurelia, SEEDED_IDS.users.prospectiveTenant]
    );

    // Maintenance requests
    await tx.query(
      `INSERT INTO maintenance_requests (id, property_id, unit_id, lease_id, reported_by, assigned_to, category, priority, title, description, status, estimated_cost, actual_cost)
       VALUES
       ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01', $1, $2, $3, $4, $5, 'hvac', 'high', 'Master Bedroom Inverter AC Airflow Drop', 'Cooling efficiency dropped after monsoon dust; filter cleaning and refrigerant pressure check needed.', 'in_progress', 4500, 0),
       ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02', $1, $2, $3, $4, $5, 'plumbing', 'medium', 'Utility Sink Mixer Cartridge Drip', 'Slow drip at hot-water cartridge in utility balcony.', 'resolved', 1800, 1650)`,
      [SEEDED_IDS.properties.aurelia, SEEDED_IDS.units.aurelia301, SEEDED_IDS.leases.activeAurelia301, SEEDED_IDS.users.activeTenant, SEEDED_IDS.users.facilityManager]
    );

    // Documents & Signature Envelope
    await tx.query(
      `INSERT INTO documents (id, property_id, unit_id, lease_id, owner_id, uploaded_by, doc_type, title, storage_key, mime_type, size_bytes, visibility)
       VALUES
       ('ffffffff-ffff-4fff-8fff-ffffffffff01', $1, $2, $3, $4, $4, 'lease_agreement', 'Aurelia Unit 301 Executed Lease (Sandbox)', 'lease-aurelia-301.txt', 'text/plain', 312, 'lease_parties'),
       ('ffffffff-ffff-4fff-8fff-ffffffffff02', $1, $2, $3, $4, $5, 'inspection_report', 'Aurelia Unit 301 Move-In Inspection', 'inspection-aurelia-301.txt', 'text/plain', 102, 'property_staff')`,
      [SEEDED_IDS.properties.aurelia, SEEDED_IDS.units.aurelia301, SEEDED_IDS.leases.activeAurelia301, SEEDED_IDS.users.owner, SEEDED_IDS.users.facilityManager]
    );

    await tx.query(
      `INSERT INTO signature_envelopes (id, lease_id, document_id, provider, external_envelope_id, status, tenant_signed_at, owner_signed_at)
       VALUES ('12121212-1212-4121-8121-121212121201', $1, 'ffffffff-ffff-4fff-8fff-ffffffffff01', 'sandbox_esign', 'env_sandbox_aurelia_301', 'signed', NOW(), NOW())`,
      [SEEDED_IDS.leases.activeAurelia301]
    );

    await tx.query(
      `INSERT INTO notifications (id, user_id, channel, title, body, status)
       VALUES
       ('13131313-1313-4131-8131-131313131301', $1, 'in_app', 'November Rent Overdue', 'Rent for 2026-11 (INR 68,000 + INR 1,000 late fee) is overdue. Please settle via the Payments center.', 'sent'),
       ('13131313-1313-4131-8131-131313131302', $2, 'in_app', 'New Rental Application Under Review', 'Kabir Malhotra submitted an application for Unit 402 at The Aurelia Residences.', 'sent')`,
      [SEEDED_IDS.users.activeTenant, SEEDED_IDS.users.owner]
    );
  });
}

if (process.argv[1] && process.argv[1].endsWith('seed.ts')) {
  seedDatabase()
    .then(async () => {
      console.log('Seed complete.');
      await closeDb();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await closeDb();
      process.exit(1);
    });
}
