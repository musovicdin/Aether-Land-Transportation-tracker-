# Transportation Management System (TMS) — Product Requirements

**MVP and future roadmap.** This document is the agreed product scope. Treat the
MVP scope as authoritative. Do not add unrelated inventory, production, or
product-traceability functionality.

## 1. Product definition

Build a multi-tenant SaaS Transportation Management System. The platform provider
operates the software; each customer company manages its own transportation
operations and resources.

The product manages the movement of cargo:

- Factory to warehouse
- Factory directly to market/customer
- Warehouse to warehouse
- Warehouse to market/customer
- Journeys containing multiple ordered stops

**The application is focused on transport operations, not on managing the products
being transported.**

Primary objectives:

1. Centralize transportation operations.
2. Manage company-owned vehicles, trailers, drivers, and locations.
3. Create and coordinate transport orders.
4. Support single-destination and multi-stop journeys.
5. Record loading, unloading, departures, arrivals, delays, and exceptions.
6. Track current transport status and preserve event history.
7. Provide operational dashboards and basic reports.
8. Enforce strict company data isolation.
9. Make the event architecture ready for future GPS integration.

## 2. Application structure

Three primary functional modules:

1. Dashboard
2. Transportation & Shipments
3. Tracking & Reports

Administrative settings are separate from these three modules and cover company
profile, users, roles, and general configuration.

Navigation:

```
Dashboard
Transportation & Shipments
├── All Transports
├── Create Transport
├── Vehicles
├── Drivers
└── Locations
Tracking & Reports
├── Transport Tracking
├── Transport History
└── Reports
Settings
├── Company Profile
├── Users & Permissions
└── General Settings
```

Navigation and available actions must be permission-aware.

## 3. Module 1 — Dashboard

Operational overview of the company's transportation activity.

MVP metrics: active transports · scheduled/upcoming transports · completed
transports (today and/or selected period) · delayed transports · available
vehicles · available drivers.

MVP sections:

- **Active transports table** — transport ID, origin, destination, vehicle,
  driver, planned departure, ETA, current status.
- **Upcoming departures** — transport, origin, destination, assigned
  vehicle/driver, planned departure.
- **Delayed transports** — transport, expected arrival, delay duration if known,
  reason if reported.
- **Recent activity timeline** — transport creation, assignments,
  loading/unloading, departure, arrival, delay/exception, completion.
- **Transport status distribution chart.**
- **Fleet availability overview.**

Later: geographic overview/map; advanced KPIs and analytics.

Dashboard values must be calculated from the current tenant's actual records.
**Never display cross-company data.**

## 4. Module 2 — Transportation & Shipments

The core operational module: transport management, vehicle management, driver
management, location management, loading/unloading operations.

### 4.1 Transport management

A transport represents one complete transportation journey. It may have:

- One origin and one destination
- One origin, multiple intermediate stops, and a final destination
- Multiple pickup and delivery stops
- An assigned vehicle and optionally a trailer
- One or more drivers if the business requires it

**Create Transport form — sections:**

**A. General information**
- Transport ID: automatically generated unique identifier
- External reference number: optional
- Transport name/description: optional
- Priority: Normal, High, Urgent
- Notes/instructions: optional
- Attachments: optional, if included in MVP

**B. Route and stops**
- Origin
- Final destination
- Ordered intermediate stops
- Stop type: Pickup, Delivery, or Both
- Planned arrival time per stop
- Planned departure time per stop, where relevant
- Each stop references a reusable company location

**C. Resource assignment**
- Vehicle
- Trailer: optional
- Driver
- Additional driver: optional

**D. Schedule**
- Planned departure date/time
- Expected arrival date/time
- Actual departure and arrival timestamps must be recorded when those events
  occur, rather than confused with planned times

**E. Cargo information — deliberately simple**
- Cargo description/type: optional
- Total weight or quantity: optional
- Handling instructions: optional

Do not create product catalogs, SKUs, inventory, product-level tracking, recipes,
or production management.

**Transport list requirements:**
- Search by transport ID or external reference
- Filter by status, vehicle, driver, origin, destination, and date range
- Sort by departure date, creation date, and status
- Open transport details
- Edit, cancel, or duplicate transports subject to permissions and lifecycle rules

Suggested list columns: transport ID/reference · route (origin → destination) ·
vehicle · driver · planned departure · ETA · status.

### 4.2 Transport details page

Every transport needs a dedicated details page showing:

- General transport information
- Route and ordered stop sequence
- Vehicle, trailer, and driver assignments
- Planned and actual schedule information
- Loading/unloading records for relevant stops
- Current status and delay/exception indicators
- Complete event timeline
- Notes and attachments, if supported
- Actions available to the current user's role

The page should make it easy to understand the transport's current state and what
must happen next.

### 4.3 Vehicle management

Each company manages its own fleet.

Fields: vehicle ID · registration/license plate · vehicle type (truck, van, etc.)
· brand/model (optional) · capacity (optional weight and/or volume) · status
(Available, Assigned, Maintenance, Inactive) · notes · optional trailer
association.

MVP functionality:
- Create, edit, view, activate/deactivate vehicles
- Set or update availability status
- Assign a vehicle to a transport
- View vehicle transport history
- **Prevent conflicting active assignments**

Later: live GPS position · maintenance scheduling · fuel consumption ·
registration/maintenance reminders · vehicle documents · advanced utilization
analytics.

### 4.4 Trailer management

Trailers are separate company resources if customers use them.

Fields: trailer ID · registration number · trailer type · optional capacity ·
status and notes.

Functionality: create/edit/deactivate trailers · assign a trailer to a transport ·
view assignment history.

If trailers are not essential to the first customer workflow, implement as a small
extension after core vehicle and transport flows.

> **Scope decision (2026-12-05): trailers are NOT required.** This section is
> retained for reference but is out of scope — no trailer CRUD, and no trailer
> association on transports. The `Trailer` entity and `trailerId` references
> elsewhere in this document should be treated as not applicable.

### 4.5 Driver management

Fields: driver ID · first and last name · phone number · email (optional) ·
driving licence number · licence category · licence expiration date ·
employment/active status · notes.

MVP functionality:
- Create, edit, and view driver profiles
- Activate/deactivate drivers
- Set availability
- Assign drivers to transports
- View assigned and completed transport history
- **Prevent conflicting active assignments**

Later: dedicated driver mobile application · driver document uploads · licence
expiration notifications · driver performance reports · driving-hours and
compliance integrations.

### 4.6 Location management

Companies create and reuse locations: factories · warehouses · distribution
centers · markets and retail stores · customer delivery points · other
pickup/delivery locations.

Fields: location ID · location name · location type · full address · city and
country · contact person (optional) · phone number (optional) · notes/access
instructions (optional).

MVP functionality: create, edit, deactivate locations · search and filter ·
reuse locations when creating transports · view location transport history if
useful.

### 4.7 Loading and unloading

Record operational loading and unloading at the relevant transport stop. **These
are transport operations, not inventory-management workflows.**

**Loading fields:** stop/location · loading started timestamp · loading completed
timestamp · responsible employee/user · cargo quantity/weight (optional) ·
confirmation · notes or discrepancy details.

**Unloading fields:** stop/location · unloading started timestamp · unloading
completed timestamp · responsible employee/user · delivered quantity/weight
(optional) · delivery confirmation · notes about damaged, missing, or excess cargo.

Create corresponding transport events for important actions. Preserve timestamps
and responsible user information.

## 5. Module 3 — Tracking & Reports

### 5.1 Transport tracking — MVP

Users can search for a transport and see: transport ID · current status · origin
and final destination · current or most recently reported location (if recorded) ·
assigned vehicle and driver · planned departure and actual departure · expected
arrival and actual arrival · stops completed and remaining · complete event
history.

**Tracking in the MVP is manual.** Authorized users record operational updates:

1. Transport is created
2. Vehicle and driver are assigned
3. Loading starts
4. Loading is completed
5. Departure is confirmed
6. Arrival at an intermediate stop is recorded
7. Pickup/unloading operations are confirmed
8. Departure from the stop is recorded
9. Final unloading/delivery is completed
10. Transport is marked completed

Do not require GPS hardware, a GPS provider, or live location access for the MVP.

### 5.2 Future GPS tracking

Later: live vehicle location · vehicles on a map · automatic location updates ·
arrival/departure detection · ETA calculation · route deviation alerts · stop
duration and idle time · vehicle location history.

**The data model and event architecture must allow GPS-generated events to appear
in the same timeline as manually created events.**

### 5.3 Transport event timeline

Every transport has a chronological event history. Event types:

Transport created · transport updated · vehicle assigned/unassigned · driver
assigned/unassigned · loading started/completed · departed · arrived at stop ·
unloading started/completed · stop completed · delay reported/cleared · exception
reported/resolved · location updated · transport completed · transport cancelled.

Event properties:

- `eventId`
- `companyId`
- `transportId`
- `eventType`
- `source` — Manual or GPS (GPS is future)
- `timestamp`
- `location`/`locationId` and/or coordinates, when relevant
- `userId`, when manually recorded
- `metadata` for structured details
- `notes`, optional

**Architecture rule:** event history is append-oriented and must be preserved. Do
not overwrite or delete historical events as a normal way of changing current
status. The current transport status may be stored as a projection/current-state
field for efficient queries, but event history remains the audit trail.
Corrections should be represented transparently rather than silently rewriting
history.

### 5.4 Reports — MVP

Useful operational reports without a complex analytics engine.

- Transport history: completed, cancelled, and other historical transports
- Delivery report: completed deliveries and delivery timestamps
- Delay report: delayed transports and recorded delay durations
- Vehicle utilization: assignment/use frequency
- Driver activity: assigned and completed transports
- Transport status report: distribution by status
- Loading/unloading report: time spent on loading/unloading operations

Report functionality: date range selection · filter by vehicle · filter by driver
· filter by status · filter by origin/destination · tabular results · basic
summary statistics.

Excel/PDF export may be implemented in phase 2 if it threatens MVP delivery.

Later: planned vs. actual journey duration · route performance · cost per
transport/kilometer · advanced fleet utilization · driver performance analytics ·
predictive delay analysis · custom report builder.

## 6. Transport lifecycle

Operational statuses:

- Draft
- Planned
- Ready for Dispatch
- Loading
- Dispatched
- In Transit
- Arrived
- Unloading
- Completed
- Cancelled

**Delay and Exception should be modeled as flags/conditions or event-driven
overlays, not exclusive lifecycle statuses.** A transport can be In Transit and
Delayed simultaneously.

Example end-to-end workflow:

1. Dispatcher creates a transport with route, schedule, and optional cargo description
2. Dispatcher assigns available vehicle, trailer, and driver
3. Loading starts and is completed at the pickup stop
4. Departure is confirmed; transport enters In Transit
5. At each stop, arrival, pickup/delivery, loading/unloading, and departure are recorded as applicable
6. Final unloading/delivery is confirmed
7. Transport is marked Completed
8. Dashboard, tracking, history, and reports reflect the resulting data

Multi-stop journeys repeat relevant stop operations for each stop. A transport
should not be considered complete until all required stops and final delivery
requirements are satisfied, unless an authorized user cancels or closes it under
an explicit exception workflow.

**Backend validation must control allowed status transitions. Do not rely on
frontend-only status rules.**

## 7. Multi-tenant SaaS requirements

**Mandatory day-one requirement.**

The platform provider operates the SaaS. Each customer company owns/manages its
own: users/memberships · transports · vehicles · trailers · drivers · locations ·
transport events · loading/unloading records · attachments and reports.

Every tenant-owned record must be scoped to a company, usually through
`companyId`. **Company A users must never be able to access Company B data.**

Tenant isolation must be enforced on the backend/database authorization layer, not
merely by filtering frontend lists. Every read, create, update, delete, export,
attachment access, and background job must respect tenant boundaries. Validate
that referenced resources (vehicle, driver, trailer, location, stop, event) belong
to the same company as the transport.

Roles:

- **Company Admin** — full access to company data and company settings
- **Transport Manager** — manage transports, resources, and reports
- **Dispatcher** — create/update transports and assign vehicles/drivers
- **Driver** — view assigned transports and perform permitted status updates
- **Viewer** — read-only tracking and reports

To reduce MVP complexity, initial roles can be **Company Admin, Dispatcher, and
Viewer**. Add a driver-facing role/workflow when the driver interface is ready.
Enforce permissions on the backend.

Platform administrator: create/manage customer companies · activate/deactivate
company accounts · view platform-level usage · manage platform-wide settings ·
manage subscriptions/plans in a later phase.

Platform administration is separate from ordinary company-user access. Do not
expose tenant operational data to other companies.

## 8. Domain model — conceptual starting point

Entities: Company · User · CompanyMembership (user's company membership and role) ·
Transport · TransportStop (ordered route stops) · Vehicle · Trailer · Driver ·
Location · TransportEvent · LoadingRecord · UnloadingRecord · Attachment (optional).

Key relationships:

- A Company has many memberships, transports, vehicles, trailers, drivers, and locations
- A Transport belongs to one Company
- A Transport has one or more ordered TransportStops
- A Transport has many TransportEvents
- A Transport can have loading/unloading records associated with relevant stops
- A Transport can be assigned a vehicle, trailer, and driver(s), subject to the chosen assignment model
- A TransportStop references a Location belonging to the same Company

Model assignments carefully. If a vehicle or driver can change during a multi-leg
journey, use assignment records or segment-level assignments rather than assuming
one immutable assignment for the entire transport. For a simpler MVP, one vehicle
and one primary driver per transport may be sufficient if that matches customer
operations.

Do not assume every conceptual entity must become a separate database table if the
selected database/domain approach supports a simpler implementation. Preserve
ownership, relationships, ordering, and history.

## 9. Technical and business rules

1. All tenant-owned records must be company-scoped.
2. Backend authorization must verify company membership and role on every protected operation.
3. Validate that linked resources belong to the same company.
4. Prevent overlapping active assignments for vehicles and drivers, considering transport schedules and operational status.
5. A transport must support an ordered list of stops.
6. Preserve transport event history.
7. Make current status efficiently queryable.
8. Manual and future GPS events must share a common event format.
9. Store timestamps consistently in UTC; display in the appropriate company/user timezone.
10. Validate lifecycle transitions on the backend.
11. Record the actor responsible for manual operational actions.
12. Handle cancellation, exceptions, and corrections without silently destroying history.
13. Ensure dashboard counts and reports are tenant-scoped.
14. Ensure exports and attachments are also protected by tenant authorization.

## 10. MVP scope — build first

The MVP must prove one complete end-to-end transport workflow for multiple
isolated companies.

**Platform foundation:** authentication · company/tenant creation and membership ·
backend tenant isolation · initial roles and permissions · company profile/basic
settings.

**Transportation & Shipments:** location CRUD · vehicle CRUD and availability ·
driver CRUD and availability · basic trailer CRUD/assignment if operationally
required · transport create/edit/list/detail · unique transport ID · one or
multiple ordered stops · vehicle/driver assignment · planned departure and ETA ·
loading/unloading confirmations · manual status updates · delay/exception
recording · event timeline · transport cancellation/completion.

**Dashboard:** active, scheduled, completed, and delayed counts · available
vehicles and drivers · active transports table · upcoming departures · delayed
transport alerts · recent activity · basic status distribution.

**Tracking & Reports:** search/filter transports · transport current status and
stop progress · full event history · transport history report · delivery report ·
delay report · basic vehicle utilization and driver activity · basic
loading/unloading duration report if feasible.

**MVP acceptance criteria:**

- A company admin can configure a company and invite/manage its users
- Users can access only their own company's data
- A dispatcher can create a transport with one or multiple stops
- A dispatcher can assign a vehicle and driver (and trailer if supported)
- The system prevents conflicting active assignments
- Authorized users can record loading/unloading operations
- A transport can be dispatched, updated through stops, and completed
- Important actions create timestamped events with actor/source information
- Users can search for transports and inspect their full history
- Managers can access basic operational reports
- Dashboard metrics reflect actual company-scoped records
- No GPS integration is required for MVP operation

## 11. Post-MVP roadmap

**Phase 2 — tracking and operational improvements:** GPS/telematics integration ·
live vehicle tracking and map · automatic location updates · automatic
arrival/departure detection · ETA calculation · route deviation alerts · stop
duration and idle time · mobile-friendly driver interface or dedicated driver app ·
delay/exception notifications · Excel/PDF export · document management · more
detailed route performance reports.

**Phase 3 — advanced TMS:** route optimization · multi-vehicle/multi-driver
journey planning · advanced fleet utilization · fuel and transport cost tracking ·
maintenance management · vehicle/driver document expiration alerts · driver
performance analytics · customer-facing transport tracking links · customer
notifications · ERP/accounting integrations · advanced analytics and custom reports.

## 12. Out of scope — do not build

- Production planning or production monitoring
- Product catalogs or SKU management
- Inventory and stock management
- Warehouse inventory operations
- Product-level traceability
- Recipes or manufacturing management
- Barcode-based product tracking
- Full ERP functionality

Only capture cargo information needed for transport operations (optional
description, type, weight/quantity, handling notes, and delivery discrepancies).
**Do not turn the application into a product or warehouse management system.**

## 13. Recommended implementation order

1. Authentication and multi-company architecture
2. Company membership, roles, and permissions
3. Locations management
4. Vehicles and (if needed) trailers
5. Drivers
6. Transport creation and management
7. Multiple stops and route workflow
8. Loading/unloading operations
9. Transport statuses and event timeline
10. Transport tracking/search
11. Dashboard
12. Basic reports

Build and validate the backend domain model, tenant isolation, lifecycle rules,
and event architecture before investing heavily in dashboard styling.

## 14. Product success definition

The MVP succeeds when a company can reliably: create a transport → assign a
vehicle and driver → load cargo → depart → visit one or more stops →
unload/deliver → complete the transport → review its history and reports.

The same product must support multiple customer companies without data leakage
between tenants.

## Final guidance

- Treat this document as the agreed product scope
- Build the MVP first; keep post-MVP features out of the initial release unless explicitly reprioritized
- Keep the three primary modules: Dashboard, Transportation & Shipments, Tracking & Reports
- Prioritize the complete transport workflow over decorative dashboards
- Design multi-tenancy and authorization correctly from the beginning
- Preserve event history and make the event model GPS-ready
- Support multi-stop transports
- Keep cargo/product data minimal and optional
- Do not implement production, inventory, warehouse stock, or product traceability features
