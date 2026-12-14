
"use strict";

/* ==========================================
   PROGRAM SKALA PRIORITAS TUGAS
   Frontend JavaScript + Backend C
========================================== */

const API_URL = "/api/tasks";

let tasks = [];
let dataLoaded = false;
let saveQueue = Promise.resolve();


/* ==========================================
   ELEMEN HTML
========================================== */

const taskForm = document.getElementById("taskForm");
const taskIdInput = document.getElementById("taskId");
const taskNameInput = document.getElementById("taskName");
const deadlineInput = document.getElementById("deadline");
const weightInput = document.getElementById("weight");
const descriptionInput = document.getElementById("description");

const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEdit");
const formTitle = document.getElementById("formTitle");

const sortSelect = document.getElementById("sortSelect");

const taskList = document.getElementById("taskList");
const archiveList = document.getElementById("archiveList");

const emptyMessage = document.getElementById("emptyMessage");
const emptyArchive = document.getElementById("emptyArchive");

const totalTasksElement = document.getElementById("totalTasks");
const activeTasksElement = document.getElementById("activeTasks");
const archivedTasksElement = document.getElementById("archivedTasks");


/* ==========================================
   INISIALISASI
========================================== */

document.addEventListener("DOMContentLoaded", initializeApp);

async function initializeApp() {
    try {
        await loadTasksFromServer();

        dataLoaded = true;

        renderTasks();
        updateStats();

        console.log("Data tugas berhasil dimuat.");

    } catch (error) {
        console.error("Gagal memuat data:", error);

        alert(
            "Gagal mengambil data dari backend C.\n\n" +
            "Pastikan server sedang berjalan dan coba muat ulang halaman."
        );
    }
}


/* ==========================================
   KOMUNIKASI BACKEND C
========================================== */

// Mengambil data tugas dari server
async function loadTasksFromServer() {
    const response = await fetch(API_URL);

    if (!response.ok) {
        throw new Error("HTTP Error: " + response.status);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
        throw new Error("Format data server tidak valid.");
    }

    tasks = data.map((task, index) => ({
        id: String(task.id ?? generateId()),
        name: String(task.name ?? ""),
        deadline: String(task.deadline ?? ""),
        weight: Number(task.weight ?? 1),
        description: String(task.description ?? ""),
        archived: Boolean(task.archived),
        manualOrder: Number(task.manualOrder ?? index)
    }));
}


// Menyimpan data tugas ke server
function saveTasksToServer() {
    const snapshot = JSON.stringify(tasks);

    saveQueue = saveQueue
        .catch(() => {})
        .then(async () => {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: snapshot
            });

            if (!response.ok) {
                const errorData = await response
                    .json()
                    .catch(() => ({}));

                throw new Error(
                    errorData.error ||
                    "Gagal menyimpan data. HTTP " + response.status
                );
            }

            return response.json();
        });

    return saveQueue;
}


// Memperbarui tampilan dan menyimpan perubahan
async function persistChanges() {
    renderTasks();
    updateStats();

    try {
        await saveTasksToServer();

        console.log("Data tugas berhasil disimpan.");

    } catch (error) {
        console.error("Gagal menyimpan data:", error);

        alert(
            "Perubahan belum berhasil disimpan ke server.\n\n" +
            error.message
        );
    }
}


/* ==========================================
   FUNGSI DASAR
========================================== */

// Membuat ID unik
function generateId() {
    if (globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }

    return (
        Date.now().toString(36) +
        Math.random().toString(36).substring(2)
    );
}


// Mendapatkan tanggal hari ini
function getToday() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// Menghitung sisa hari menuju deadline
function getDaysRemaining(deadline) {
    if (!deadline) {
        return null;
    }

    const todayDate = new Date(getToday() + "T00:00:00");
    const deadlineDate = new Date(deadline + "T00:00:00");

    return Math.round(
        (deadlineDate - todayDate) / (1000 * 60 * 60 * 24)
    );
}


// Memeriksa apakah tugas melewati deadline
function isOverdue(task) {
    const remaining = getDaysRemaining(task.deadline);

    return remaining !== null && remaining < 0;
}


// Menghitung prioritas gabungan
// 50% bobot + 50% urgensi deadline
function calculatePriority(task) {
    const remaining = getDaysRemaining(task.deadline);

    let urgency = 0;

    if (remaining === null || remaining >= 30) {
        urgency = 0;
    } else if (remaining <= 0) {
        urgency = 100;
    } else {
        urgency = 100 - (remaining / 30 * 100);
    }

    return (
        Number(task.weight) * 0.5 +
        urgency * 0.5
    );
}


// Format tanggal
function formatDate(dateString) {
    if (!dateString) {
        return "-";
    }

    const date = new Date(dateString + "T00:00:00");

    return date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}


// Membuat elemen teks dengan aman
function createTextElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    element.textContent = text;

    return element;
}


/* ==========================================
   TAMBAH DAN EDIT TUGAS
========================================== */

taskForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!dataLoaded) {
        alert("Data belum berhasil dimuat dari server.");
        return;
    }

    const name = taskNameInput.value.trim();
    const deadline = deadlineInput.value;
    const weight = Number(weightInput.value);
    const description = descriptionInput.value.trim();

    if (!name || !deadline || !weightInput.value) {
        alert("Mohon lengkapi data tugas.");
        return;
    }

    if (!Number.isFinite(weight) || weight < 1 || weight > 100) {
        alert("Bobot harus berada di antara 1 sampai 100.");
        return;
    }

    const editingId = taskIdInput.value;

    if (editingId) {
        const task = tasks.find(item => item.id === editingId);

        if (!task) {
            alert("Tugas yang ingin diedit tidak ditemukan.");
            return;
        }

        task.name = name;
        task.deadline = deadline;
        task.weight = weight;
        task.description = description;

    } else {
        const nextOrder = tasks.length
            ? Math.max(...tasks.map(task => task.manualOrder)) + 1
            : 0;

        tasks.push({
            id: generateId(),
            name,
            deadline,
            weight,
            description,
            archived: false,
            manualOrder: nextOrder
        });
    }

    resetForm();

    await persistChanges();
});


// Mengisi form untuk mengedit tugas
function editTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task || task.archived) {
        return;
    }

    taskIdInput.value = task.id;
    taskNameInput.value = task.name;
    deadlineInput.value = task.deadline;
    weightInput.value = task.weight;
    descriptionInput.value = task.description;

    formTitle.textContent = "Edit Tugas";
    submitButton.textContent = "Simpan Perubahan";
    cancelEditButton.hidden = false;

    taskForm.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


// Mengembalikan form ke kondisi awal
function resetForm() {
    taskForm.reset();

    taskIdInput.value = "";

    formTitle.textContent = "Tambah Tugas";
    submitButton.textContent = "Tambah Tugas";
    cancelEditButton.hidden = true;
}

cancelEditButton.addEventListener("click", resetForm);


/* ==========================================
   HAPUS TUGAS
========================================== */

async function deleteTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) {
        return;
    }

    const confirmation = confirm(
        `Apakah Anda yakin ingin menghapus tugas "${task.name}"?`
    );

    if (!confirmation) {
        return;
    }

    tasks = tasks.filter(item => item.id !== id);

    if (taskIdInput.value === id) {
        resetForm();
    }

    await persistChanges();
}


/* ==========================================
   ARSIP DAN PULIHKAN
========================================== */

async function archiveTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) {
        return;
    }

    task.archived = true;

    if (taskIdInput.value === id) {
        resetForm();
    }

    await persistChanges();
}


async function restoreTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) {
        return;
    }

    task.archived = false;

    await persistChanges();
}


/* ==========================================
   URUTAN MANUAL
========================================== */

async function moveTask(id, direction) {
    const activeTasks = tasks
        .filter(task => !task.archived)
        .sort((a, b) => a.manualOrder - b.manualOrder);

    const currentIndex = activeTasks.findIndex(
        task => task.id === id
    );

    const targetIndex = currentIndex + direction;

    if (
        currentIndex === -1 ||
        targetIndex < 0 ||
        targetIndex >= activeTasks.length
    ) {
        return;
    }

    const currentTask = activeTasks[currentIndex];
    const targetTask = activeTasks[targetIndex];

    const temporaryOrder = currentTask.manualOrder;

    currentTask.manualOrder = targetTask.manualOrder;
    targetTask.manualOrder = temporaryOrder;

    sortSelect.value = "manual";

    await persistChanges();
}


/* ==========================================
   PENGURUTAN
========================================== */

sortSelect.addEventListener("change", renderTasks);

function getSortedTasks(taskArray) {
    const result = [...taskArray];

    switch (sortSelect.value) {

        case "deadline-asc":
            result.sort((a, b) =>
                a.deadline.localeCompare(b.deadline)
            );
            break;

        case "deadline-desc":
            result.sort((a, b) =>
                b.deadline.localeCompare(a.deadline)
            );
            break;

        case "weight-desc":
            result.sort((a, b) =>
                b.weight - a.weight
            );
            break;

        case "weight-asc":
            result.sort((a, b) =>
                a.weight - b.weight
            );
            break;

        case "priority":
            result.sort((a, b) =>
                calculatePriority(b) - calculatePriority(a)
            );
            break;

        case "manual":
        default:
            result.sort((a, b) =>
                a.manualOrder - b.manualOrder
            );
            break;
    }

    return result;
}


/* ==========================================
   MEMBUAT KARTU TUGAS
========================================== */

function createTaskElement(task, index, total) {
    const card = document.createElement("article");
    card.className = "task-card";

    const header = document.createElement("div");
    header.className = "task-header";

    const title = createTextElement(
        "h3",
        "task-name",
        task.name
    );

    const remaining = getDaysRemaining(task.deadline);

    if (isOverdue(task)) {
        const warning = createTextElement(
            "span",
            "overdue-warning",
            "Melebihi Deadline"
        );

        title.appendChild(warning);

    } else if (remaining === 0) {
        const warning = createTextElement(
            "span",
            "deadline-warning",
            "Deadline Hari Ini"
        );

        title.appendChild(warning);
    }

    header.appendChild(title);

    const details = document.createElement("div");
    details.className = "task-details";

    details.appendChild(
        createTextElement(
            "p",
            "",
            "Deadline: " + formatDate(task.deadline)
        )
    );

    details.appendChild(
        createTextElement(
            "p",
            "",
            "Bobot: " + task.weight + "/100"
        )
    );

    details.appendChild(
        createTextElement(
            "p",
            "",
            "Prioritas: " + calculatePriority(task).toFixed(1) + "/100"
        )
    );

    if (task.description) {
        details.appendChild(
            createTextElement(
                "p",
                "task-description",
                task.description
            )
        );
    }

    const actions = document.createElement("div");
    actions.className = "task-actions";

    if (sortSelect.value === "manual") {
        const moveUp = createActionButton(
            "btn-move",
            "↑",
            "move-up",
            task.id
        );

        moveUp.disabled = index === 0;
        moveUp.title = "Pindahkan ke atas";

        const moveDown = createActionButton(
            "btn-move",
            "↓",
            "move-down",
            task.id
        );

        moveDown.disabled = index === total - 1;
        moveDown.title = "Pindahkan ke bawah";

        actions.append(moveUp, moveDown);
    }

    actions.append(
        createActionButton("btn-edit", "Edit", "edit", task.id),
        createActionButton("btn-archive", "Arsipkan", "archive", task.id),
        createActionButton("btn-delete", "Hapus", "delete", task.id)
    );

    card.append(header, details, actions);

    return card;
}


// Membuat tombol aksi
function createActionButton(className, label, action, id) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.textContent = label;

    button.dataset.action = action;
    button.dataset.id = id;

    return button;
}


/* ==========================================
   MENAMPILKAN TUGAS AKTIF
========================================== */

function renderTasks() {
    const activeTasks = tasks.filter(task => !task.archived);

    const archivedTasks = tasks.filter(task => task.archived);

    const sortedTasks = getSortedTasks(activeTasks);

    taskList.replaceChildren();

    emptyMessage.hidden = sortedTasks.length > 0;

    sortedTasks.forEach((task, index) => {
        taskList.appendChild(
            createTaskElement(task, index, sortedTasks.length)
        );
    });

    renderArchive(archivedTasks);
}


/* ==========================================
   MENAMPILKAN ARSIP
========================================== */

function renderArchive(archivedTasks) {
    archiveList.replaceChildren();

    emptyArchive.hidden = archivedTasks.length > 0;

    const sortedArchive = [...archivedTasks].sort(
        (a, b) => a.manualOrder - b.manualOrder
    );

    sortedArchive.forEach(task => {
        const card = document.createElement("article");

        card.className = "task-card archived-task";

        const header = document.createElement("div");
        header.className = "task-header";

        header.appendChild(
            createTextElement("h3", "task-name", task.name)
        );

        const details = document.createElement("div");
        details.className = "task-details";

        details.appendChild(
            createTextElement(
                "p",
                "",
                "Deadline: " + formatDate(task.deadline)
            )
        );

        details.appendChild(
            createTextElement(
                "p",
                "",
                "Bobot: " + task.weight + "/100"
            )
        );

        if (task.description) {
            details.appendChild(
                createTextElement(
                    "p",
                    "task-description",
                    task.description
                )
            );
        }

        const actions = document.createElement("div");
        actions.className = "task-actions";

        actions.append(
            createActionButton(
                "btn-restore",
                "Pulihkan",
                "restore",
                task.id
            ),
            createActionButton(
                "btn-delete",
                "Hapus",
                "delete",
                task.id
            )
        );

        card.append(header, details, actions);

        archiveList.appendChild(card);
    });
}


/* ==========================================
   EVENT TOMBOL TUGAS
========================================== */

function handleTaskAction(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) {
        return;
    }

    const action = button.dataset.action;
    const id = button.dataset.id;

    switch (action) {

        case "edit":
            editTask(id);
            break;

        case "delete":
            deleteTask(id);
            break;

        case "archive":
            archiveTask(id);
            break;

        case "restore":
            restoreTask(id);
            break;

        case "move-up":
            moveTask(id, -1);
            break;

        case "move-down":
            moveTask(id, 1);
            break;
    }
}

taskList.addEventListener("click", handleTaskAction);
archiveList.addEventListener("click", handleTaskAction);


/* ==========================================
   STATISTIK
========================================== */

function updateStats() {
    const total = tasks.length;

    const archived = tasks.filter(
        task => task.archived
    ).length;

    const active = total - archived;

    totalTasksElement.textContent = total;
    activeTasksElement.textContent = active;
    archivedTasksElement.textContent = archived;
}
