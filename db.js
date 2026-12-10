// Auto-generated from database.sql
const SCHEMA_SQL = `
-- Library Management System database (SQLite)

CREATE TABLE books (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  author           TEXT    NOT NULL,
  category         TEXT    NOT NULL,
  copies_total     INTEGER NOT NULL,
  copies_available INTEGER NOT NULL
);

CREATE TABLE members (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  name      TEXT NOT NULL,
  email     TEXT NOT NULL,
  phone     TEXT,
  joined_on TEXT DEFAULT (date('now','localtime'))
);

CREATE TABLE issues (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id     INTEGER NOT NULL REFERENCES books(id),
  member_id   INTEGER NOT NULL REFERENCES members(id),
  issue_date  TEXT NOT NULL,
  due_date    TEXT NOT NULL,
  return_date TEXT,
  fine        REAL DEFAULT 0
);

INSERT INTO books (title, author, category, copies_total, copies_available) VALUES
 ('Head First Java',            'Kathy Sierra',      'Programming', 4, 4),
 ('Database System Concepts',   'Abraham Silberschatz','Database',  3, 3),
 ('Clean Code',                 'Robert C. Martin',  'Programming', 3, 3),
 ('Wings of Fire',              'A.P.J. Abdul Kalam','Biography',   5, 5),
 ('Ponniyin Selvan',            'Kalki',             'Fiction',     4, 4),
 ('Introduction to Algorithms', 'Thomas Cormen',     'Computer Science', 2, 2),
 ('The Alchemist',              'Paulo Coelho',      'Fiction',     3, 3),
 ('Learning SQL',               'Alan Beaulieu',     'Database',    3, 3);

INSERT INTO members (name, email, phone) VALUES
 ('Arun Kumar',  'arun@example.com',  '9876543210'),
 ('Priya S',     'priya@example.com', '9123456780'),
 ('Karthik R',   'karthik@example.com','9988776655'),
 ('Divya M',     'divya@example.com', '9090909090');

-- sample transactions (one overdue, one active, one returned late)
INSERT INTO issues (book_id, member_id, issue_date, due_date, return_date, fine) VALUES
 (1, 1, date('now','localtime','-20 days'), date('now','localtime','-13 days'), NULL, 0),
 (3, 2, date('now','localtime','-2 days'),  date('now','localtime','+5 days'),  NULL, 0),
 (2, 3, date('now','localtime','-15 days'), date('now','localtime','-8 days'),  date('now','localtime','-5 days'), 15);

-- fix availability for the two books still issued
UPDATE books SET copies_available = copies_available - 1 WHERE id IN (1, 3);
`;
