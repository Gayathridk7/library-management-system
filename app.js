const FINE_PER_DAY = 5;      // ₹ per late day
const LOAN_DAYS = 7;         // days a book can be kept
const MAX_BOOKS = 3;         // max books per member

let db;
let message = '';
let errorMsg = '';
let bookSearch = '';

const $ = (s) => document.querySelector(s);
const money = (n) => '₹' + Number(n || 0).toFixed(2);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Database helpers ---------- */
function query(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function saveDb() {
  try {
    const bytes = db.export();
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    localStorage.setItem('library_db', btoa(bin));
  } catch (e) {}
}

function loadDb() {
  try {
    const s = localStorage.getItem('library_db');
    if (!s) return null;
    const bin = atob(s);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  } catch (e) { return null; }
}

function resetDb() {
  if (!confirm('Reset database to sample data? All your changes will be lost.')) return;
  try { localStorage.removeItem('library_db'); } catch (e) {}
  location.reload();
}

function notices() {
  let html = '';
  if (message) html += `<div class="alert">${esc(message)}</div>`;
  if (errorMsg) html += `<div class="error">${esc(errorMsg)}</div>`;
  message = ''; errorMsg = '';
  return html;
}

/* ---------- Navigation ---------- */
function showView(name) {
  if (name === 'dashboard') renderDashboard();
  else if (name === 'books') renderBooks();
  else if (name === 'members') renderMembers();
  else if (name === 'issue') renderIssue();
  else if (name === 'history') renderHistory();
  else if (name === 'sql') renderSql();
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const s = query(`
    SELECT
      (SELECT COUNT(*) FROM books)   AS books,
      (SELECT COUNT(*) FROM members) AS members,
      (SELECT COUNT(*) FROM issues WHERE return_date IS NULL) AS issued,
      (SELECT COUNT(*) FROM issues WHERE return_date IS NULL
                                    AND due_date < date('now','localtime')) AS overdue`)[0];

  const overdue = query(`
    SELECT b.title, m.name, i.due_date,
           CAST(julianday(date('now','localtime')) - julianday(i.due_date) AS INTEGER) AS days_late
    FROM issues i
    JOIN books b   ON b.id = i.book_id
    JOIN members m ON m.id = i.member_id
    WHERE i.return_date IS NULL AND i.due_date < date('now','localtime')
    ORDER BY days_late DESC`);

  $('#app').innerHTML = `
    ${notices()}
    <h1>Dashboard</h1>
    <div class="stats">
      <div class="stat"><div class="num">${s.books}</div><div class="label">Book Titles</div></div>
      <div class="stat"><div class="num">${s.members}</div><div class="label">Members</div></div>
      <div class="stat"><div class="num">${s.issued}</div><div class="label">Books Issued</div></div>
      <div class="stat warn"><div class="num">${s.overdue}</div><div class="label">Overdue</div></div>
    </div>
    <h2>Overdue Books</h2>
    ${overdue.length ? `<div class="scroll"><table>
      <tr><th>Book</th><th>Member</th><th>Due Date</th><th>Days Late</th><th>Fine</th></tr>
      ${overdue.map((r) => `<tr><td>${esc(r.title)}</td><td>${esc(r.name)}</td><td>${esc(r.due_date)}</td>
        <td>${r.days_late}</td><td>${money(r.days_late * FINE_PER_DAY)}</td></tr>`).join('')}
    </table></div>` : '<p class="muted">No overdue books 🎉</p>'}
    <button class="btn gray" onclick="resetDb()">Reset database</button>`;
}

/* ---------- Books ---------- */
function renderBooks() {
  $('#app').innerHTML = `
    ${notices()}
    <h1>Books</h1>
    <div class="panel">
      <h3>Add New Book</h3>
      <div class="row">
        <input id="bTitle" placeholder="Title">
        <input id="bAuthor" placeholder="Author">
        <input id="bCategory" placeholder="Category">
        <input id="bCopies" type="number" min="1" value="1" style="max-width:100px">
        <button class="btn" onclick="addBook()">Add Book</button>
      </div>
    </div>
    <div class="toolbar"><input id="bSearch" placeholder="Search by title, author or category..." value="${esc(bookSearch)}"></div>
    <div id="bookList"></div>`;
  $('#bSearch').addEventListener('input', (e) => { bookSearch = e.target.value; drawBookList(); });
  drawBookList();
}

function drawBookList() {
  const like = '%' + bookSearch + '%';
  const rows = query(
    `SELECT * FROM books
     WHERE title LIKE ? OR author LIKE ? OR category LIKE ?
     ORDER BY title`, [like, like, like]);
  $('#bookList').innerHTML = rows.length ? `<div class="scroll"><table>
    <tr><th>ID</th><th>Title</th><th>Author</th><th>Category</th><th>Available</th><th></th></tr>
    ${rows.map((b) => `<tr>
      <td>${b.id}</td><td>${esc(b.title)}</td><td>${esc(b.author)}</td><td>${esc(b.category)}</td>
      <td><span class="tag ${b.copies_available > 0 ? 'ok' : 'late'}">${b.copies_available} / ${b.copies_total}</span></td>
      <td><button class="btn small danger" onclick="deleteBook(${b.id})">Delete</button></td></tr>`).join('')}
  </table></div>` : '<p class="muted">No books found.</p>';
}

function addBook() {
  const title = $('#bTitle').value.trim();
  const author = $('#bAuthor').value.trim();
  const category = $('#bCategory').value.trim();
  const copies = parseInt($('#bCopies').value, 10);
  if (!title || !author || !category || !(copies > 0)) { alert('Please fill all fields correctly.'); return; }
  db.run('INSERT INTO books (title, author, category, copies_total, copies_available) VALUES (?,?,?,?,?)',
    [title, author, category, copies, copies]);
  saveDb();
  message = `Book "${title}" added.`;
  renderBooks();
}

function deleteBook(id) {
  const active = query('SELECT COUNT(*) AS n FROM issues WHERE book_id = ? AND return_date IS NULL', [id])[0].n;
  if (active > 0) { errorMsg = 'Cannot delete: this book is currently issued to a member.'; renderBooks(); return; }
  if (!confirm('Delete this book?')) return;
  db.run('DELETE FROM issues WHERE book_id = ?', [id]);
  db.run('DELETE FROM books WHERE id = ?', [id]);
  saveDb();
  message = 'Book deleted.';
  renderBooks();
}

/* ---------- Members ---------- */
function renderMembers() {
  const rows = query(`
    SELECT m.*, (SELECT COUNT(*) FROM issues i WHERE i.member_id = m.id AND i.return_date IS NULL) AS holding
    FROM members m ORDER BY m.name`);
  $('#app').innerHTML = `
    ${notices()}
    <h1>Members</h1>
    <div class="panel">
      <h3>Add New Member</h3>
      <div class="row">
        <input id="mName" placeholder="Full name">
        <input id="mEmail" type="email" placeholder="Email">
        <input id="mPhone" placeholder="Phone">
        <button class="btn" onclick="addMember()">Add Member</button>
      </div>
    </div>
    ${rows.length ? `<div class="scroll"><table>
      <tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Books Held</th><th></th></tr>
      ${rows.map((m) => `<tr><td>${m.id}</td><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${esc(m.phone)}</td>
        <td>${esc(m.joined_on)}</td><td>${m.holding}</td>
        <td><button class="btn small danger" onclick="deleteMember(${m.id})">Delete</button></td></tr>`).join('')}
    </table></div>` : '<p class="muted">No members yet.</p>'}`;
}

function addMember() {
  const name = $('#mName').value.trim();
  const email = $('#mEmail').value.trim();
  const phone = $('#mPhone').value.trim();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) { alert('Enter a valid name and email.'); return; }
  db.run('INSERT INTO members (name, email, phone) VALUES (?,?,?)', [name, email, phone]);
  saveDb();
  message = `Member "${name}" added.`;
  renderMembers();
}

function deleteMember(id) {
  const active = query('SELECT COUNT(*) AS n FROM issues WHERE member_id = ? AND return_date IS NULL', [id])[0].n;
  if (active > 0) { errorMsg = 'Cannot delete: this member still has unreturned books.'; renderMembers(); return; }
  if (!confirm('Delete this member?')) return;
  db.run('DELETE FROM issues WHERE member_id = ?', [id]);
  db.run('DELETE FROM members WHERE id = ?', [id]);
  saveDb();
  message = 'Member deleted.';
  renderMembers();
}

/* ---------- Issue / Return ---------- */
function renderIssue() {
  const members = query('SELECT id, name FROM members ORDER BY name');
  const books = query('SELECT id, title, copies_available FROM books WHERE copies_available > 0 ORDER BY title');
  const active = query(`
    SELECT i.id, b.title, m.name, i.issue_date, i.due_date,
           CASE WHEN i.due_date < date('now','localtime')
                THEN CAST(julianday(date('now','localtime')) - julianday(i.due_date) AS INTEGER) ELSE 0 END AS days_late
    FROM issues i
    JOIN books b   ON b.id = i.book_id
    JOIN members m ON m.id = i.member_id
    WHERE i.return_date IS NULL
    ORDER BY i.due_date`);

  $('#app').innerHTML = `
    ${notices()}
    <h1>Issue / Return Books</h1>
    <div class="panel">
      <h3>Issue a Book</h3>
      <p class="muted">Loan period: ${LOAN_DAYS} days · Fine: ₹${FINE_PER_DAY}/day · Max ${MAX_BOOKS} books per member</p>
      <div class="row">
        <select id="iMember">${members.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select>
        <select id="iBook">${books.map((b) => `<option value="${b.id}">${esc(b.title)} (${b.copies_available} left)</option>`).join('')}</select>
        <button class="btn" onclick="issueBook()">Issue Book</button>
      </div>
    </div>
    <h2>Currently Issued</h2>
    ${active.length ? `<div class="scroll"><table>
      <tr><th>Book</th><th>Member</th><th>Issued</th><th>Due</th><th>Status</th><th>Fine</th><th></th></tr>
      ${active.map((r) => `<tr>
        <td>${esc(r.title)}</td><td>${esc(r.name)}</td><td>${esc(r.issue_date)}</td><td>${esc(r.due_date)}</td>
        <td>${r.days_late > 0 ? `<span class="tag late">${r.days_late} days late</span>` : '<span class="tag ok">On time</span>'}</td>
        <td>${money(r.days_late * FINE_PER_DAY)}</td>
        <td><button class="btn small" onclick="returnBook(${r.id})">Return</button></td></tr>`).join('')}
    </table></div>` : '<p class="muted">No books are currently issued.</p>'}`;
}

function issueBook() {
  const memberSel = $('#iMember'), bookSel = $('#iBook');
  if (!memberSel.value || !bookSel.value) { alert('No member or no available book.'); return; }
  const memberId = Number(memberSel.value), bookId = Number(bookSel.value);

  const holding = query('SELECT COUNT(*) AS n FROM issues WHERE member_id = ? AND return_date IS NULL', [memberId])[0].n;
  if (holding >= MAX_BOOKS) { errorMsg = `This member already holds ${MAX_BOOKS} books. Return one first.`; renderIssue(); return; }

  try {
    db.run('BEGIN');
    db.run(`INSERT INTO issues (book_id, member_id, issue_date, due_date)
            VALUES (?, ?, date('now','localtime'), date('now','localtime', ?))`,
           [bookId, memberId, `+${LOAN_DAYS} days`]);
    db.run('UPDATE books SET copies_available = copies_available - 1 WHERE id = ? AND copies_available > 0', [bookId]);
    db.run('COMMIT');
    saveDb();
    message = 'Book issued successfully.';
  } catch (e) {
    try { db.run('ROLLBACK'); } catch (x) {}
    errorMsg = 'Could not issue book: ' + e.message;
  }
  renderIssue();
}

function returnBook(issueId) {
  try {
    db.run('BEGIN');
    db.run(`UPDATE issues
            SET return_date = date('now','localtime'),
                fine = MAX(0, CAST(julianday(date('now','localtime')) - julianday(due_date) AS INTEGER)) * ?
            WHERE id = ?`, [FINE_PER_DAY, issueId]);
    db.run('UPDATE books SET copies_available = copies_available + 1 WHERE id = (SELECT book_id FROM issues WHERE id = ?)', [issueId]);
    db.run('COMMIT');
    saveDb();
    const fine = query('SELECT fine FROM issues WHERE id = ?', [issueId])[0].fine;
    message = fine > 0 ? `Book returned. Fine to collect: ${money(fine)}` : 'Book returned. No fine.';
  } catch (e) {
    try { db.run('ROLLBACK'); } catch (x) {}
    errorMsg = 'Could not return book: ' + e.message;
  }
  renderIssue();
}

/* ---------- History ---------- */
function renderHistory() {
  const rows = query(`
    SELECT i.id, b.title, m.name, i.issue_date, i.due_date, i.return_date, i.fine
    FROM issues i
    JOIN books b   ON b.id = i.book_id
    JOIN members m ON m.id = i.member_id
    ORDER BY i.id DESC`);
  const totalFine = query('SELECT COALESCE(SUM(fine),0) AS t FROM issues')[0].t;

  $('#app').innerHTML = `
    <h1>Issue History</h1>
    <p>Total fine collected: <strong>${money(totalFine)}</strong></p>
    <div class="scroll"><table>
      <tr><th>#</th><th>Book</th><th>Member</th><th>Issued</th><th>Due</th><th>Returned</th><th>Fine</th></tr>
      ${rows.map((r) => `<tr><td>${r.id}</td><td>${esc(r.title)}</td><td>${esc(r.name)}</td><td>${esc(r.issue_date)}</td>
        <td>${esc(r.due_date)}</td>
        <td>${r.return_date ? esc(r.return_date) : '<span class="tag late">Not returned</span>'}</td>
        <td>${money(r.fine)}</td></tr>`).join('')}
    </table></div>`;
}

/* ---------- SQL Console ---------- */
function renderSql() {
  $('#app').innerHTML = `
    <h1>SQL Console</h1>
    <p class="muted">Run any SQL query. Tables: books, members, issues.</p>
    <textarea id="sqlbox" class="sql">SELECT m.name, COUNT(*) AS total_issued
FROM issues i
JOIN members m ON m.id = i.member_id
GROUP BY m.name
ORDER BY total_issued DESC;</textarea>
    <p><button class="btn" onclick="runSql()">▶ Run Query</button></p>
    <div id="result"></div>`;
}

function runSql() {
  const out = $('#result');
  try {
    const results = db.exec($('#sqlbox').value);
    saveDb();
    if (!results.length) { out.innerHTML = '<div class="alert">Query executed successfully (no rows returned).</div>'; return; }
    out.innerHTML = results.map((r) => `
      <div class="scroll"><table>
        <tr>${r.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>
        ${r.values.map((row) => `<tr>${row.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}
      </table></div>`).join('');
  } catch (e) {
    out.innerHTML = `<div class="error">${esc(e.message)}</div>`;
  }
}

/* ---------- Start ---------- */
initSqlJs({ locateFile: (f) => 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/' + f })
  .then((SQL) => {
    const saved = loadDb();
    db = saved ? new SQL.Database(saved) : new SQL.Database();
    if (!saved) { db.exec(SCHEMA_SQL); saveDb(); }
    showView('dashboard');
  })
  .catch((err) => {
    $('#app').innerHTML = `<div class="error">Could not load the database engine. Check your internet connection and refresh.<br>${esc(err.message || err)}</div>`;
  });
