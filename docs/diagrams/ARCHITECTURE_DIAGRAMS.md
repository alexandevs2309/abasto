# Diagramas — COLMADO OS (Fase 0)

## 1. Contexto

```mermaid
flowchart TB
  Owner[Dueño/Admin] --> UI[COLMADO OS UI]
  Cashier[Cajero] --> UI
  Stock[Almacén] --> UI
  UI --> Core[Núcleo modular]
  Core --> LocalDB[(DB Local)]
  Core --> CentralDB[(DB Central)]
  Core --> Sync[Sync]
  Core --> Fiscal[Fiscal Adapter]
  Core --> HW[Device Bridge]
  Sync <--> Cloud[Central SaaS/Server]
  Fiscal --> DGII[DGII e-CF]
  HW --> Devices[Impresora/Cajón/Báscula/Scanner]
```

## 2. Contenedores

```mermaid
flowchart LR
  subgraph Desktop
    A1[Angular UI] --> B1[Local Core API]
    B1 --> C1[(SQLite)]
    B1 --> D1[Device Bridge]
    B1 --> E1[Sync Agent]
  end
  subgraph LocalServer
    A2[Web UI] --> B2[Django/DRF]
    B2 --> C2[(PostgreSQL)]
  end
  subgraph Cloud
    A3[Admin Web] --> B3[Django/DRF]
    B3 --> C3[(PostgreSQL)]
    B3 --> R[(Redis)]
    R --> W[Workers]
  end
  E1 <--> B2
  B2 <--> B3
```

## 3. Dominios

```mermaid
flowchart TD
  IAM[Identity] --> ORG[Org/Tenancy]
  ORG --> CAT[Catalog]
  ORG --> SALES[Sales/POS]
  CAT --> SALES
  SALES --> INV[Inventory]
  SALES --> CASH[Cash/Finance]
  SALES --> FISCAL[Fiscal]
  PUR[Purchasing] --> INV
  CUS[Customers/Credit] --> SALES
  SALES --> AUD[Audit]
  INV --> AUD
  SALES --> SYNC[Sync]
  INV --> SYNC
  HW[Device Bridge] --> SALES
```

## 4. Sync

```mermaid
sequenceDiagram
  participant UI as POS UI
  participant Local as Local Core+DB
  participant Outbox as Outbox
  participant Agent as Sync Agent
  participant Server as Server/Central

  UI->>Local: Confirm sale
  Local->>Local: TX business data
  Local->>Outbox: TX event
  Local-->>UI: Confirmed locally
  Agent->>Outbox: Read pending
  Agent->>Server: Push batch
  Server-->>Agent: accepted/duplicate/rejected
  Agent->>Outbox: Mark acked
```

## 5. Despliegue

```mermaid
flowchart TB
  subgraph Store[Colmado/Sucursal]
    POS1[Desktop POS] 
    POS2[Desktop POS]
    LS[Local Server opcional]
    POS1 <--LAN--> LS
    POS2 <--LAN--> LS
  end
  LS <--Internet opcional--> Cloud[Cloud Central]
  POS1 <--Internet opcional--> Cloud
```


## 6. Estados fiscales (independiente)

```mermaid
stateDiagram-v2
  [*] --> NOT_REQUIRED
  [*] --> PENDING_DATA
  PENDING_DATA --> ASSIGNED
  ASSIGNED --> SIGNED
  SIGNED --> SUBMITTED
  SUBMITTED --> ACCEPTED
  SUBMITTED --> REJECTED
  SUBMITTED --> CONTINGENCY
  CONTINGENCY --> SUBMITTED
  REJECTED --> PENDING_DATA
```
