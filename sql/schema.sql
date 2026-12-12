-- ============================================================================
-- Library-Cloud — sql/schema.sql
-- Distributed library lending system (mall-cloud style: reader / book / loan
-- microservices behind one API gateway).
--
-- Target engine: MySQL 8.x  (also loads under H2 in MODE=MySQL, which is the
-- persistence used by the Spring Cloud services described in the defence deck).
--
-- The three tables mirror the entities of the running system exactly:
--   service-reader -> reader      (accounts, login/JWT, BR-7 status)
--   service-book   -> book        (catalogue, stock, BR-3 conditional deduction)
--   service-loan   -> loan        (loan records, state machine, BR-4/5/6)
-- loan_config persists the BR-1..BR-4 parameters that the live system manages
-- through Nacos config (loan.limit.*), for reference / local runs without Nacos.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- reader — library accounts (1 admin + 3 readers seeded; BR-7: only ACTIVE
-- readers may borrow, BR-8: admin endpoints require role = ADMIN)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reader (
  id            BIGINT        NOT NULL,
  username      VARCHAR(50)   NOT NULL,
  password_hash VARCHAR(100)  NOT NULL,          -- BCrypt hash (demo seed: see seed.sql)
  real_name     VARCHAR(100)  NOT NULL,
  role          VARCHAR(10)   NOT NULL,          -- ADMIN | READER
  status        VARCHAR(10)   NOT NULL,          -- ACTIVE | BLOCKED
  created_at    BIGINT        NOT NULL,          -- unix epoch seconds
  CONSTRAINT pk_reader PRIMARY KEY (id),
  CONSTRAINT uq_reader_username UNIQUE (username)
);

-- ---------------------------------------------------------------------------
-- book — catalogue + stock (BR-3: deduction is a conditional UPDATE
--        ... SET available_copies = available_copies - 1
--        WHERE id = ? AND available_copies >= 1)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS book (
  id               BIGINT        NOT NULL,
  title            VARCHAR(200)  NOT NULL,
  author           VARCHAR(150)  NOT NULL,
  category         VARCHAR(50)   NOT NULL,
  isbn             VARCHAR(20)   NOT NULL,
  total_copies     INT           NOT NULL DEFAULT 0,
  available_copies INT           NOT NULL DEFAULT 0,
  shelf            VARCHAR(10),
  CONSTRAINT pk_book PRIMARY KEY (id),
  CONSTRAINT uq_book_isbn UNIQUE (isbn),
  CONSTRAINT ck_book_stock CHECK (available_copies >= 0 AND available_copies <= total_copies)
);

-- ---------------------------------------------------------------------------
-- loan — lending records + state machine
--   (none) --borrow--> BORROWED --renew--> BORROWED
--   BORROWED --overdue scan--> OVERDUE
--   BORROWED/OVERDUE --return--> RETURNED   (stock restored, days-late computed)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS loan (
  id          BIGINT       NOT NULL,
  reader_id   BIGINT       NOT NULL,
  book_id     BIGINT       NOT NULL,
  borrow_time BIGINT       NOT NULL,               -- unix epoch seconds
  due_time    BIGINT       NOT NULL,               -- borrow_time + loan.limit.loan-days
  return_time BIGINT       NULL,
  renew_count INT          NOT NULL DEFAULT 0,     -- BR-4: at most 2 renewals (+15 d each)
  status      VARCHAR(10)  NOT NULL,               -- BORROWED | OVERDUE | RETURNED
  CONSTRAINT pk_loan PRIMARY KEY (id),
  CONSTRAINT fk_loan_reader FOREIGN KEY (reader_id) REFERENCES reader (id),
  CONSTRAINT fk_loan_book   FOREIGN KEY (book_id)  REFERENCES book (id),
  CONSTRAINT ck_loan_status CHECK (status IN ('BORROWED', 'OVERDUE', 'RETURNED'))
);

CREATE INDEX IF NOT EXISTS idx_loan_reader_status ON loan (reader_id, status);   -- BR-1/BR-2 lookups
CREATE INDEX IF NOT EXISTS idx_loan_book          ON loan (book_id);
CREATE INDEX IF NOT EXISTS idx_loan_due           ON loan (due_time);            -- BR-6 overdue scan

-- ---------------------------------------------------------------------------
-- loan_config — Nacos-managed limits (loan.limit.*), persisted here so the
-- schema is self-contained for local runs without a Nacos server.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS loan_config (
  config_key   VARCHAR(50)  NOT NULL,
  config_value VARCHAR(100) NOT NULL,
  description  VARCHAR(200),
  CONSTRAINT pk_loan_config PRIMARY KEY (config_key)
);
