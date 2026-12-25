// "Can I Bunk?" - all features:
// 1. Add, edit and delete subjects.
// 2. Required attendance percentage (default 75).
// 3. Mark each class Present or Absent, with Undo for the last mark.
// 4. Show each subject's percentage and "You can miss X classes"
//    or "Attend the next X classes".
// 5. Save everything in localStorage.

// The key we use to store our data in localStorage.
const STORAGE_KEY = "canIBunk";

// The list of subjects. Each subject is { id, name, present, absent }.
let subjects = [];

// Next free id for a new subject.
let nextId = 1;

// Id of the subject we are editing right now. null means we are adding.
let editingId = null;

// The required attendance percentage. The default is 75.
let requiredPercent = 75;

// Remember the last mark so Undo can take it back. null means nothing to undo.
// Example: { subjectId: 1, type: "present" }
let lastAction = null;

// Get the page elements we need.
const form = document.getElementById("subject-form");
const formTitle = document.getElementById("form-title");
const input = document.getElementById("subject-input");
const submitBtn = document.getElementById("submit-btn");
const message = document.getElementById("form-message");
const list = document.getElementById("subject-list");
const emptyMessage = document.getElementById("empty-message");
const percentForm = document.getElementById("percent-form");
const percentInput = document.getElementById("percent-input");
const percentMessage = document.getElementById("percent-message");
const undoBtn = document.getElementById("undo-btn");
const undoMessage = document.getElementById("undo-message");
const countsCard = document.getElementById("counts-card");
const countsTitle = document.getElementById("counts-title");
const countsForm = document.getElementById("counts-form");
const countsPresent = document.getElementById("counts-present");
const countsAbsent = document.getElementById("counts-absent");
const countsCancel = document.getElementById("counts-cancel");
const countsMessage = document.getElementById("counts-message");

// Id of the subject whose counts we are editing. null means the form is closed.
let editingCountsId = null;

// ---------- Saving and loading ----------

// Save all data in localStorage. It stays after the page is closed.
function saveState() {
  const data = {
    subjects: subjects,
    nextId: nextId,
    requiredPercent: requiredPercent,
    lastAction: lastAction
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// Load saved data from localStorage when the page opens.
function loadState() {
  const savedText = localStorage.getItem(STORAGE_KEY);

  // No saved data yet: keep the starting values.
  if (savedText === null) {
    return;
  }

  // Saved text must be valid JSON. If it is not, keep the starting values.
  let saved;
  try {
    saved = JSON.parse(savedText);
  } catch (error) {
    return;
  }

  if (!saved || !Array.isArray(saved.subjects)) {
    return;
  }

  // Rebuild the subjects with safe values.
  subjects = [];
  for (let i = 0; i < saved.subjects.length; i++) {
    const s = saved.subjects[i];
    subjects.push({
      id: Number(s.id),
      name: String(s.name),
      present: Number(s.present) || 0,
      absent: Number(s.absent) || 0
    });
  }

  if (Number.isInteger(saved.nextId) && saved.nextId > 0) {
    nextId = saved.nextId;
  }

  const percent = Number(saved.requiredPercent);
  if (Number.isInteger(percent) && percent >= 0 && percent <= 100) {
    requiredPercent = percent;
  }

  if (saved.lastAction && (saved.lastAction.type === "present" || saved.lastAction.type === "absent")) {
    lastAction = saved.lastAction;
  } else {
    lastAction = null;
  }
}

// ---------- Attendance maths ----------

// Return the attendance percentage for a subject, or null if it has no classes.
function getPercent(subject) {
  const total = subject.present + subject.absent;
  if (total === 0) {
    return null;
  }
  return (subject.present * 100) / total;
}

// Turn a number into text like "75%" or "66.7%".
function formatPercent(value) {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) {
    return rounded + "%";
  }
  return rounded.toFixed(1) + "%";
}

// Pick "class" for 1, and "classes" for every other number.
function classWord(count) {
  if (count === 1) {
    return "class";
  }
  return "classes";
}

// Work out the attendance message for one subject.
// Return { text, level } where level is "ok", "bad" or "neutral".
function getStatus(subject) {
  const total = subject.present + subject.absent;

  // Case: no classes yet.
  if (total === 0) {
    return { text: "No classes yet.", level: "neutral" };
  }

  // "Meets the rule" means present / total is at least requiredPercent / 100.
  // We compare whole numbers: present * 100 >= requiredPercent * total.
  const meets = subject.present * 100 >= requiredPercent * total;

  if (meets) {
    // Case: the rule is 0%. Any number of classes can be missed.
    if (requiredPercent === 0) {
      return { text: "The rule is 0%. You can miss any class.", level: "ok" };
    }

    // Find the largest x where present * 100 >= requiredPercent * (total + x).
    // This gives: x <= (present * 100 - requiredPercent * total) / requiredPercent.
    const top = subject.present * 100 - requiredPercent * total;

    // The small 1e-9 stops a tiny rounding error from making x one too small.
    const canMiss = Math.floor(top / requiredPercent + 1e-9);

    return {
      text: "You can miss " + canMiss + " " + classWord(canMiss) + ".",
      level: "ok"
    };
  }

  // Below the rule. Find the smallest x where
  // (present + x) * 100 >= requiredPercent * (total + x).
  let need = 0;

  if (requiredPercent === 100) {
    // Case: the rule is 100%. Every absent class must be made up.
    need = total - subject.present;
  } else {
    // This gives: x >= (requiredPercent * total - present * 100) / (100 - requiredPercent).
    const top = requiredPercent * total - subject.present * 100;
    const bottom = 100 - requiredPercent;
    need = Math.ceil(top / bottom - 1e-9);
  }

  return {
    text: "Attend the next " + need + " " + classWord(need) + ".",
    level: "bad"
  };
}

// ---------- Showing the subjects ----------

// Show a red error message under the subject form.
function showMessage(text) {
  message.textContent = text;
}

// Draw the subject list again from the subjects array.
function renderSubjects() {
  // Clear the old list.
  list.innerHTML = "";

  // Show the "no subjects" text only when the list is empty.
  if (subjects.length === 0) {
    emptyMessage.classList.remove("hidden");
  } else {
    emptyMessage.classList.add("hidden");
  }

  // Make one row for each subject.
  for (let i = 0; i < subjects.length; i++) {
    const subject = subjects[i];

    const item = document.createElement("li");
    item.className = "subject-item";

    const info = document.createElement("div");
    info.className = "subject-info";

    const nameSpan = document.createElement("span");
    nameSpan.className = "subject-name";
    nameSpan.textContent = subject.name;

    const counts = document.createElement("span");
    counts.className = "subject-counts";
    counts.textContent =
      "Present: " + subject.present + "  |  Absent: " + subject.absent;

    // The percentage line. It is empty when there are no classes yet.
    const percent = getPercent(subject);
    const percentSpan = document.createElement("span");
    percentSpan.className = "subject-percent";
    percentSpan.textContent = percent === null ? "" : formatPercent(percent);

    // The "You can miss..." or "Attend the next..." line.
    const status = getStatus(subject);
    const statusSpan = document.createElement("span");
    statusSpan.className = "subject-status " + status.level;
    statusSpan.textContent = status.text;

    info.appendChild(nameSpan);
    info.appendChild(counts);
    info.appendChild(percentSpan);
    info.appendChild(statusSpan);

    const actions = document.createElement("div");
    actions.className = "subject-actions";

    const presentBtn = document.createElement("button");
    presentBtn.className = "btn-small btn-present";
    presentBtn.textContent = "Present";
    presentBtn.onclick = function () {
      markClass(subject.id, "present");
    };

    const absentBtn = document.createElement("button");
    absentBtn.className = "btn-small btn-absent";
    absentBtn.textContent = "Absent";
    absentBtn.onclick = function () {
      markClass(subject.id, "absent");
    };

    const editBtn = document.createElement("button");
    editBtn.className = "btn-small btn-edit";
    editBtn.textContent = "Edit";
    editBtn.onclick = function () {
      startEdit(subject.id);
    };

    const countsBtn = document.createElement("button");
    countsBtn.className = "btn-small btn-edit";
    countsBtn.textContent = "Edit counts";
    countsBtn.onclick = function () {
      startCountsEdit(subject.id);
    };

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn-small btn-delete";
    deleteBtn.textContent = "Delete";
    deleteBtn.onclick = function () {
      deleteSubject(subject.id);
    };

    actions.appendChild(presentBtn);
    actions.appendChild(absentBtn);
    actions.appendChild(editBtn);
    actions.appendChild(countsBtn);
    actions.appendChild(deleteBtn);

    item.appendChild(info);
    item.appendChild(actions);

    list.appendChild(item);
  }

  // Undo works only when there is a last mark.
  undoBtn.disabled = lastAction === null;

  // Every redraw also saves the data.
  saveState();
}

// ---------- Subject actions ----------

// Find a subject by its id. Return the subject, or null if it is not found.
function findSubject(id) {
  for (let i = 0; i < subjects.length; i++) {
    if (subjects[i].id === id) {
      return subjects[i];
    }
  }
  return null;
}

// Check the typed name. Return true if it is OK, false if not.
function isValidName(name) {
  // Empty name: not OK.
  if (name === "") {
    showMessage("Subject name cannot be empty.");
    return false;
  }

  // Duplicate name: not OK. We ignore capital letters.
  for (let i = 0; i < subjects.length; i++) {
    const same = subjects[i].name.toLowerCase() === name.toLowerCase();
    // When editing, the subject can keep its own name.
    const isItself = subjects[i].id === editingId;
    if (same && !isItself) {
      showMessage("That subject already exists.");
      return false;
    }
  }

  return true;
}

// Add a new subject, or save the edited one.
function handleSubmit(event) {
  // Stop the page from reloading.
  event.preventDefault();

  // Trim removes spaces at the start and end.
  const name = input.value.trim();

  if (!isValidName(name)) {
    return;
  }

  if (editingId === null) {
    // Add a new subject with no classes yet.
    subjects.push({ id: nextId, name: name, present: 0, absent: 0 });
    nextId = nextId + 1;
  } else {
    // Save the new name for the subject we are editing.
    for (let i = 0; i < subjects.length; i++) {
      if (subjects[i].id === editingId) {
        subjects[i].name = name;
      }
    }
    stopEdit();
  }

  // Clear the form and show the list again.
  input.value = "";
  showMessage("");
  renderSubjects();
}

// Put a subject into the form so the user can change its name.
function startEdit(id) {
  const found = findSubject(id);
  if (found === null) {
    return;
  }

  editingId = id;
  formTitle.textContent = "Edit subject";
  submitBtn.textContent = "Save";
  input.value = found.name;
  input.focus();
  showMessage("");
}

// Put the form back to "Add" mode.
function stopEdit() {
  editingId = null;
  formTitle.textContent = "Add a subject";
  submitBtn.textContent = "Add";
}

// Delete the subject with this id.
function deleteSubject(id) {
  // Make a new list without the deleted subject.
  const newList = [];
  for (let i = 0; i < subjects.length; i++) {
    if (subjects[i].id !== id) {
      newList.push(subjects[i]);
    }
  }
  subjects = newList;

  // Drop the Undo step if it points to the deleted subject.
  if (lastAction !== null && lastAction.subjectId === id) {
    lastAction = null;
    undoMessage.textContent = "";
  }

  // Close the counts form if it was open for this subject.
  if (editingCountsId === id) {
    closeCountsForm();
  }

  // If we were editing this subject, stop editing.
  if (editingId === id) {
    stopEdit();
    input.value = "";
  }

  renderSubjects();
}

// Mark one class Present or Absent and remember it for Undo.
function markClass(id, type) {
  const subject = findSubject(id);
  if (subject === null) {
    return;
  }

  if (type === "present") {
    subject.present = subject.present + 1;
  } else {
    subject.absent = subject.absent + 1;
  }

  lastAction = { subjectId: id, type: type };
  undoMessage.textContent = "";
  renderSubjects();
}

// Take back the last mark.
function undoLast() {
  if (lastAction === null) {
    return;
  }

  const subject = findSubject(lastAction.subjectId);
  if (subject !== null) {
    if (lastAction.type === "present") {
      subject.present = subject.present - 1;
    } else {
      subject.absent = subject.absent - 1;
    }
  }

  // Only one step of Undo.
  lastAction = null;
  undoMessage.textContent = "Last mark removed.";
  renderSubjects();
}

// ---------- Required percentage ----------

// Check the typed percentage. Return the number, or null if it is not valid.
function readPercent() {
  const text = percentInput.value.trim();

  // Empty box: not valid.
  if (text === "") {
    percentMessage.classList.remove("ok");
    percentMessage.textContent = "Enter a number from 0 to 100.";
    return null;
  }

  const value = Number(text);

  // The value must be a whole number from 0 to 100.
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    percentMessage.classList.remove("ok");
    percentMessage.textContent = "Enter a whole number from 0 to 100.";
    return null;
  }

  return value;
}

// Save the new percentage when the form is sent.
function handlePercentSubmit(event) {
  event.preventDefault();

  const value = readPercent();
  if (value === null) {
    return;
  }

  requiredPercent = value;
  percentMessage.textContent = "Saved: " + requiredPercent + "%";
  percentMessage.classList.add("ok");

  // The messages under each subject depend on the percentage. Redraw them.
  renderSubjects();
}

// ---------- Edit counts by hand ----------

// Check one counts box. Return a whole number 0 or more, or null if it is bad.
function readCount(inputBox) {
  const text = inputBox.value.trim();
  if (text === "") {
    return null;
  }
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}

// Open the counts form for one subject and fill it with its numbers.
function startCountsEdit(id) {
  const subject = findSubject(id);
  if (subject === null) {
    return;
  }

  editingCountsId = id;
  countsTitle.textContent = "Edit counts: " + subject.name;
  countsPresent.value = subject.present;
  countsAbsent.value = subject.absent;
  countsMessage.textContent = "";
  countsCard.classList.remove("hidden");
  countsPresent.focus();
  countsCard.scrollIntoView({ behavior: "smooth", block: "center" });
}

// Hide the counts form.
function closeCountsForm() {
  editingCountsId = null;
  countsMessage.textContent = "";
  countsCard.classList.add("hidden");
}

// Save the typed counts when the form is sent.
function handleCountsSubmit(event) {
  event.preventDefault();

  const present = readCount(countsPresent);
  const absent = readCount(countsAbsent);

  if (present === null || absent === null) {
    countsMessage.textContent = "Enter whole numbers, 0 or more, in both boxes.";
    return;
  }

  const subject = findSubject(editingCountsId);
  if (subject === null) {
    closeCountsForm();
    return;
  }

  subject.present = present;
  subject.absent = absent;

  // Undo can no longer take back an old mark, because the counts changed.
  lastAction = null;
  undoMessage.textContent = "";

  closeCountsForm();
  renderSubjects();
}

// ---------- Start the page ----------

// Listen for the form submit.
form.addEventListener("submit", handleSubmit);
percentForm.addEventListener("submit", handlePercentSubmit);
undoBtn.addEventListener("click", undoLast);
countsForm.addEventListener("submit", handleCountsSubmit);
countsCancel.addEventListener("click", closeCountsForm);

// Load saved data, then show the first view.
loadState();
percentInput.value = requiredPercent;
renderSubjects();
