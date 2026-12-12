-- ============================================================================
-- Library-Cloud — sql/seed.sql
-- Demo seed data, identical to the seed of the running system:
--   1 admin + 3 readers (one BLOCKED, demonstrating BR-7)
--   16 books across 6 categories (real ISBNs -> Open Library covers)
--   2 pre-made loans: one healthy BORROWED, one past-due (OVERDUE-scan demo)
--
-- Timestamps use unix epoch seconds via UNIX_TIMESTAMP(NOW() - INTERVAL n DAY)
-- so relative demo states (an active loan, an overdue loan) hold whenever the
-- seed is imported.  On H2 in MODE=MySQL, replace these expressions with
-- literal epoch numbers if the INTERVAL arithmetic is unavailable in your H2
-- version.  The in-browser runtime (frontend/ + backend/) computes the same
-- offsets relative to page load, so its demo states always hold.
--
-- password_hash holds real BCrypt digests of the documented demo passwords
-- ($2b$ prefix — accepted by Spring Security's BCryptPasswordEncoder):
--   admin123   -> admin   account
--   reader123  -> reader1 / reader2 / reader3 accounts
-- ============================================================================

-- ---------------------------------------------------------------------------
-- readers (BR-7: reader3 is BLOCKED -> borrow attempts fail with B0102)
-- ---------------------------------------------------------------------------
INSERT INTO reader (id, username, password_hash, real_name, role, status, created_at) VALUES
  (1, 'admin',   '$2b$10$knu96k3wLAl9Yk4W/uiY8eMyu2pIHfRQzVrHgsNgq3ZSfogewzgzS', 'Library Administrator', 'ADMIN',  'ACTIVE',  UNIX_TIMESTAMP(NOW() - INTERVAL 120 DAY)),
  (2, 'reader1', '$2b$10$7wZaTr0DiulryzOAz5NijevgL2KPt3pIRuRcgqw.WABQ7hv7agdgG', 'Alice Wang',            'READER', 'ACTIVE',  UNIX_TIMESTAMP(NOW() - INTERVAL 60  DAY)),
  (3, 'reader2', '$2b$10$7wZaTr0DiulryzOAz5NijevgL2KPt3pIRuRcgqw.WABQ7hv7agdgG', 'Bob Chen',              'READER', 'ACTIVE',  UNIX_TIMESTAMP(NOW() - INTERVAL 45  DAY)),
  (4, 'reader3', '$2b$10$7wZaTr0DiulryzOAz5NijevgL2KPt3pIRuRcgqw.WABQ7hv7agdgG', 'Carol Liu',             'READER', 'BLOCKED', UNIX_TIMESTAMP(NOW() - INTERVAL 30  DAY));

-- ---------------------------------------------------------------------------
-- catalogue — 16 titles, 6 categories, real ISBNs
-- (available_copies < total_copies on books #5 / #7 / #11 / #14 because the
--  two seeded loans hold those copies out)
-- ---------------------------------------------------------------------------
INSERT INTO book (id, title, author, category, isbn, total_copies, available_copies, shelf) VALUES
  (1,  'Clean Code',                                                    'Robert C. Martin',                   'Software',    '9780132350884', 3, 3, 'A-01'),
  (2,  'The Pragmatic Programmer',                                      'Hunt & Thomas',                      'Software',    '9780201616224', 2, 2, 'A-02'),
  (3,  'Design Patterns',                                               'Gamma, Helm, Johnson, Vlissides',    'Software',    '9780201633610', 1, 1, 'A-03'),
  (4,  'Structure and Interpretation of Computer Programs',             'Abelson & Sussman',                  'Programming', '9780262510875', 2, 2, 'B-01'),
  (5,  'Introduction to Algorithms',                                    'Cormen, Leiserson, Rivest, Stein',   'Programming', '9780262033848', 4, 3, 'B-02'),
  (6,  'The Mythical Man-Month',                                        'Fred Brooks',                        'Management',  '9780201835953', 2, 2, 'C-01'),
  (7,  'Database System Concepts',                                      'Silberschatz, Korth, Sudarshan',     'Databases',   '9780073523323', 3, 2, 'D-01'),
  (8,  'Computer Networking: A Top-Down Approach',                      'Kurose & Ross',                      'Networks',    '9780132856201', 2, 2, 'E-01'),
  (9,  'Refactoring: Improving the Design of Existing Code',            'Martin Fowler',                      'Software',    '9780201485677', 2, 2, 'A-04'),
  (10, 'The Clean Coder',                                               'Robert C. Martin',                   'Software',    '9780137081073', 2, 2, 'A-05'),
  (11, 'Domain-Driven Design: Tackling Complexity in the Heart of Software', 'Eric Evans',                  'Software',    '9780321125217', 2, 1, 'A-06'),
  (12, 'Effective Java',                                                'Joshua Bloch',                       'Programming', '9780134685991', 3, 3, 'B-03'),
  (13, 'JavaScript: The Good Parts',                                    'Douglas Crockford',                  'Programming', '9780596517748', 2, 2, 'B-04'),
  (14, 'Designing Data-Intensive Applications',                         'Martin Kleppmann',                   'Databases',   '9781449373320', 3, 2, 'D-02'),
  (15, 'The Phoenix Project',                                           'Gene Kim, Kevin Behr, George Spafford', 'Management', '9781942788295', 2, 2, 'C-02'),
  (16, 'Cracking the Coding Interview',                                 'Gayle Laakmann McDowell',            'Programming', '9780984782857', 2, 2, 'B-05');

-- ---------------------------------------------------------------------------
-- pre-made loans (BR-6 demo: loan 9002 is 5 days past due -> the admin
-- overdue scan marks it OVERDUE; loan 9001 is a healthy active loan)
-- ---------------------------------------------------------------------------
INSERT INTO loan (id, reader_id, book_id, borrow_time, due_time, return_time, renew_count, status) VALUES
  (9001, 3, 7, UNIX_TIMESTAMP(NOW() - INTERVAL 10 DAY), UNIX_TIMESTAMP(NOW() + INTERVAL 20 DAY), NULL, 0, 'BORROWED'),
  (9002, 2, 5, UNIX_TIMESTAMP(NOW() - INTERVAL 45 DAY), UNIX_TIMESTAMP(NOW() - INTERVAL 5  DAY), NULL, 0, 'BORROWED');

-- ---------------------------------------------------------------------------
-- loan-limit configuration (BR-1..BR-4) — managed live by Nacos config
-- (loan.limit.*) in the running system; persisted here for offline reference
-- ---------------------------------------------------------------------------
INSERT INTO loan_config (config_key, config_value, description) VALUES
  ('loan.limit.max-active',  '5',  'BR-1: maximum simultaneously active loans per reader (B0301)'),
  ('loan.limit.loan-days',   '30', 'BR-4: loan period in days'),
  ('loan.limit.renew-days',  '15', 'BR-4: renewal extension in days (B0401)'),
  ('loan.limit.max-renewals','2',  'BR-4: maximum number of renewals per loan (B0401)');
