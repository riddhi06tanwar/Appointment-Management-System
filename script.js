'use strict'; // Strict mode: catches common mistakes (e.g. using an undeclared variable)

/* =====================================================
   1. STATE AND STORAGE
   "State" = the data the app remembers. Here it is ONE array of objects.
   localStorage keeps it even after the page is closed (it stores TEXT only,
   so we convert with JSON.stringify / JSON.parse).
   ===================================================== */

const STORAGE_KEY = 'appointments';
let appointments = []; // the app's single source of truth

// ----- Regular expressions (RegExp) -----
const NAME_REGEX = /^[A-Za-z][A-Za-z\s'.-]{1,49}$/;      // letters/spaces, 2-50 characters
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;      // text@text.text
const PHONE_REGEX = /^(\+91[\s-]?)?[6-9]\d{9}$/;          // optional +91, then 10 digits starting 6-9

/* =====================================================
   2. FINDING HTML ELEMENTS (DOM)
   document.getElementById() returns the element so we can read or change it.
   ===================================================== */

const form = document.getElementById('bookingForm');
const alertBox = document.getElementById('alertBox');
const tableBody = document.getElementById('appointmentBody');
const searchBox = document.getElementById('searchBox');
const statusFilter = document.getElementById('statusFilter');
const resetBtn = document.getElementById('resetBtn');
const dateInput = document.getElementById('date');

// The form fields we validate (id of input, and id of its error message <div>)
const fieldIds = ['fullName', 'email', 'phone', 'provider', 'date', 'timeSlot'];

/* =====================================================
   3. HELPER FUNCTIONS
   ===================================================== */

// Today's date as "YYYY-MM-DD" (local time). padStart adds a leading zero: 5 -> "05".
function toISODate(dateObject) {
  const year = dateObject.getFullYear();
  const month = String(dateObject.getMonth() + 1).padStart(2, '0'); // months start at 0
  const day = String(dateObject.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

// Today + some days (can be negative for past dates)
function dateFromToday(daysToAdd) {
  const dateObject = new Date();
  dateObject.setDate(dateObject.getDate() + daysToAdd);
  return toISODate(dateObject);
}

// "2026-12-05" -> "05 Dec 2026"
function formatDate(isoDate) {
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

// Sample appointments (dates are relative to today so they always look sensible)
function getSampleData() {
  return [
    { id: 'seed-1', fullName: 'Priya Patel', email: 'priya@example.com', phone: '9876543210',
      provider: 'Dr. Anita Sharma (General Physician)', date: dateFromToday(1),
      timeSlot: '10:00', notes: 'Fever and cough', status: 'Upcoming' },
    { id: 'seed-2', fullName: 'Arjun Mehta', email: 'arjun@example.com', phone: '9123456780',
      provider: 'Dr. Rahul Verma (Dentist)', date: dateFromToday(2),
      timeSlot: '14:00', notes: 'Tooth cleaning', status: 'Upcoming' },
    { id: 'seed-3', fullName: 'Sneha Reddy', email: 'sneha@example.com', phone: '9988776655',
      provider: 'Dr. Meera Iyer (Dermatologist)', date: dateFromToday(-2),
      timeSlot: '11:00', notes: 'Skin check-up', status: 'Completed' }
  ];
}

/* =====================================================
   4. LOCALSTORAGE: LOAD AND SAVE (with try/catch)
   try/catch stops the app from crashing if storage is blocked or the data is damaged.
   ===================================================== */

function saveAppointments() {
  try {
    // Array of objects -> JSON text
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appointments));
  } catch (error) {
    showAlert('Could not save data: ' + error.message, 'danger');
  }
}

function loadAppointments() {
  try {
    const savedText = localStorage.getItem(STORAGE_KEY); // returns null if nothing saved yet
    if (savedText === null) {
      // First visit: pre-load the sample data and save it
      appointments = getSampleData();
      saveAppointments();
    } else {
      appointments = JSON.parse(savedText); // JSON text -> array of objects
    }
  } catch (error) {
    // Data was corrupted: fall back to the samples
    console.error('Load error:', error);
    appointments = getSampleData();
    saveAppointments();
  }
}

/* =====================================================
   5. ALERTS (Bootstrap alert created with DOM methods)
   ===================================================== */

function showAlert(message, type) {
  alertBox.innerHTML = '';                         // remove any old alert

  const alertDiv = document.createElement('div'); // 1. create an element
  alertDiv.className = 'alert alert-' + type + ' alert-dismissible fade show';
  alertDiv.setAttribute('role', 'alert');
  alertDiv.textContent = message;                  // 2. set its text (textContent is safe)

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'btn-close';
  closeButton.setAttribute('data-bs-dismiss', 'alert'); // Bootstrap closes it on click
  closeButton.setAttribute('aria-label', 'Close');
  alertDiv.appendChild(closeButton);

  alertBox.appendChild(alertDiv);                  // 3. add it to the page
}

/* =====================================================
   6. VALIDATION
   Returns an object of errors, e.g. { email: 'Enter a valid email.' }.
   An empty object means everything is valid.
   ===================================================== */

function validateForm(values) {
  const errors = {};

  if (values.fullName === '') {
    errors.fullName = 'Full name is required.';
  } else if (!NAME_REGEX.test(values.fullName)) {
    errors.fullName = 'Use 2-50 letters only.';
  }

  if (values.email === '') {
    errors.email = 'Email is required.';
  } else if (!EMAIL_REGEX.test(values.email)) {
    errors.email = 'Enter a valid email, e.g. name@example.com.';
  }

  if (values.phone === '') {
    errors.phone = 'Phone number is required.';
  } else if (!PHONE_REGEX.test(values.phone)) {
    errors.phone = 'Enter a valid 10-digit mobile number.';
  }

  if (values.provider === '') {
    errors.provider = 'Please select a provider.';
  }

  if (values.date === '') {
    errors.date = 'Please choose a date.';
  } else if (values.date < toISODate(new Date())) {
    // "YYYY-MM-DD" text can be compared directly with < and >
    errors.date = 'Date cannot be in the past.';
  }

  if (values.timeSlot === '') {
    errors.timeSlot = 'Please choose a time slot.';
  }

  return errors;
}

// Duplicate check: same provider + date + time (cancelled appointments free the slot)
function isSlotTaken(provider, date, timeSlot) {
  for (const appointment of appointments) {
    if (appointment.provider === provider &&
        appointment.date === date &&
        appointment.timeSlot === timeSlot &&
        appointment.status !== 'Cancelled') {
      return true;
    }
  }
  return false;
}

// Show or clear the red error messages under the fields
function showFieldErrors(errors) {
  for (const id of fieldIds) {
    const input = document.getElementById(id);
    const errorDiv = document.getElementById(id + 'Error');
    if (errors[id]) {
      input.classList.add('is-invalid');       // Bootstrap shows the red border + message
      errorDiv.textContent = errors[id];
    } else {
      input.classList.remove('is-invalid');
      errorDiv.textContent = '';
    }
  }
}

/* =====================================================
   7. BOOKING (form submit)
   ===================================================== */

function handleBooking(event) {
  event.preventDefault(); // stop the browser from reloading the page

  // Read the values and trim() removes extra spaces at both ends
  const values = {
    fullName: document.getElementById('fullName').value.trim(),
    email: document.getElementById('email').value.trim().toLowerCase(),
    phone: document.getElementById('phone').value.trim(),
    provider: document.getElementById('provider').value,
    date: document.getElementById('date').value,
    timeSlot: document.getElementById('timeSlot').value,
    notes: document.getElementById('notes').value.trim()
  };

  const errors = validateForm(values);
  showFieldErrors(errors);

  // Object.keys(errors).length > 0 means "there is at least one error"
  if (Object.keys(errors).length > 0) {
    showAlert('Please fix the highlighted fields and try again.', 'danger');
    return; // stop here, nothing is saved
  }

  if (isSlotTaken(values.provider, values.date, values.timeSlot)) {
    showAlert('That provider is already booked at this date and time. Choose another slot.', 'warning');
    return;
  }

  // Build the new appointment object and add it to the array
  const newAppointment = {
    id: 'appt-' + Date.now(), // unique id from the current time in milliseconds
    fullName: values.fullName,
    email: values.email,
    phone: values.phone,
    provider: values.provider,
    date: values.date,
    timeSlot: values.timeSlot,
    notes: values.notes,
    status: 'Upcoming'
  };
  appointments.push(newAppointment);

  saveAppointments();   // update localStorage
  renderAll();          // update the page
  form.reset();         // clear the form
  showAlert('Appointment booked successfully for ' + newAppointment.fullName + '!', 'success');
}

/* =====================================================
   8. CHANGING AN APPOINTMENT (Complete / Cancel / Delete)
   ===================================================== */

function changeStatus(id, newStatus) {
  for (const appointment of appointments) {
    if (appointment.id === id) {
      appointment.status = newStatus;
    }
  }
  saveAppointments();
  renderAll();
}

function deleteAppointment(id) {
  // filter() keeps every appointment EXCEPT the one with this id
  appointments = appointments.filter(function (appointment) {
    return appointment.id !== id;
  });
  saveAppointments();
  renderAll();
}

/* =====================================================
   9. RENDERING (turning the array into HTML on the page)
   Rule: change the DATA first, then call renderAll() to redraw.
   ===================================================== */

// Small helpers to build table cells without writing HTML strings
function createCell(text) {
  const cell = document.createElement('td');
  cell.textContent = text;
  return cell;
}

function createActionButton(label, className, action, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-sm ' + className;
  button.textContent = label;
  button.dataset.action = action; // becomes data-action="..." in the HTML
  button.dataset.id = id;
  return button;
}

function renderTable() {
  const searchText = searchBox.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;

  // 1. Filter by status and search text
  const visible = appointments.filter(function (appointment) {
    const matchesStatus = selectedStatus === 'All' || appointment.status === selectedStatus;
    const matchesSearch =
      appointment.fullName.toLowerCase().includes(searchText) ||
      appointment.provider.toLowerCase().includes(searchText);
    return matchesStatus && matchesSearch;
  });

  // 2. Sort by date, then time (earliest first)
  visible.sort(function (a, b) {
    return (a.date + a.timeSlot).localeCompare(b.date + b.timeSlot);
  });

  // 3. Clear the old rows
  tableBody.innerHTML = '';

  // 4. Nothing to show?
  if (visible.length === 0) {
    const row = document.createElement('tr');
    const cell = createCell('No appointments found.');
    cell.colSpan = 6; // span all 6 columns
    cell.className = 'text-center text-muted';
    row.appendChild(cell);
    tableBody.appendChild(row);
    return;
  }

  // 5. Build one row per appointment using a for...of loop
  for (const appointment of visible) {
    const row = document.createElement('tr');

    // Name cell with the email below it
    const nameCell = createCell(appointment.fullName);
    const emailSpan = document.createElement('span');
    emailSpan.className = 'small-email';
    emailSpan.textContent = appointment.email;
    nameCell.appendChild(emailSpan);

    // Status cell with a coloured Bootstrap badge
    const statusCell = document.createElement('td');
    const badge = document.createElement('span');
    let badgeColor = 'primary';
    if (appointment.status === 'Completed') {
      badgeColor = 'success';
    } else if (appointment.status === 'Cancelled') {
      badgeColor = 'danger';
    }
    badge.className = 'badge bg-' + badgeColor;
    badge.textContent = appointment.status;
    statusCell.appendChild(badge);

    // Actions cell: Complete/Cancel only for Upcoming appointments
    const actionCell = document.createElement('td');
    const actionDiv = document.createElement('div');
    actionDiv.className = 'action-buttons';
    if (appointment.status === 'Upcoming') {
      actionDiv.appendChild(createActionButton('Complete', 'btn-outline-success', 'complete', appointment.id));
      actionDiv.appendChild(createActionButton('Cancel', 'btn-outline-warning', 'cancel', appointment.id));
    }
    actionDiv.appendChild(createActionButton('Delete', 'btn-outline-danger', 'delete', appointment.id));
    actionCell.appendChild(actionDiv);

    // Put all cells into the row, then the row into the table
    row.appendChild(nameCell);
    row.appendChild(createCell(appointment.provider));
    row.appendChild(createCell(formatDate(appointment.date)));
    row.appendChild(createCell(appointment.timeSlot));
    row.appendChild(statusCell);
    row.appendChild(actionCell);
    tableBody.appendChild(row);
  }
}

// Count appointments by status and update the badges
function renderSummary() {
  let upcoming = 0;
  let completed = 0;
  let cancelled = 0;

  for (const appointment of appointments) {
    if (appointment.status === 'Upcoming') {
      upcoming++;
    } else if (appointment.status === 'Completed') {
      completed++;
    } else if (appointment.status === 'Cancelled') {
      cancelled++;
    }
  }

  document.getElementById('countTotal').textContent = appointments.length;
  document.getElementById('countUpcoming').textContent = upcoming;
  document.getElementById('countCompleted').textContent = completed;
  document.getElementById('countCancelled').textContent = cancelled;
}

function renderAll() {
  renderTable();
  renderSummary();
}

/* =====================================================
   10. EVENT LISTENERS (connect user actions to functions)
   ===================================================== */

form.addEventListener('submit', handleBooking);

// Re-draw the table every time the user types or changes the filter
searchBox.addEventListener('input', renderTable);
statusFilter.addEventListener('change', renderTable);

// EVENT DELEGATION: one listener on the table body handles clicks of ALL row buttons.
// This works even though the buttons are created later by JavaScript.
tableBody.addEventListener('click', function (event) {
  const button = event.target.closest('button[data-action]');
  if (!button) {
    return; // the click was not on an action button
  }

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === 'complete') {
    changeStatus(id, 'Completed');
    showAlert('Appointment marked as completed.', 'success');
  } else if (action === 'cancel') {
    if (confirm('Cancel this appointment?')) {
      changeStatus(id, 'Cancelled');
      showAlert('Appointment cancelled.', 'warning');
    }
  } else if (action === 'delete') {
    if (confirm('Delete this appointment permanently?')) {
      deleteAppointment(id);
      showAlert('Appointment deleted.', 'secondary');
    }
  }
});

resetBtn.addEventListener('click', function () {
  if (confirm('Replace all appointments with the sample data?')) {
    appointments = getSampleData();
    saveAppointments();
    renderAll();
    showAlert('Sample data restored.', 'info');
  }
});

/* =====================================================
   11. START THE APP
   ===================================================== */

dateInput.min = toISODate(new Date()); // the date picker blocks past dates
loadAppointments();                    // read from localStorage (or load samples)
renderAll();                           // draw the table and summary