
// ==========================================
// PROGRAM SKALA PRIORITAS TUGAS
// Frontend JavaScript + Backend C
// ==========================================

// Kode akses bersama disimpan selama tab browser aktif
const ACCESS_CODE_KEY = "skalaPrioritasAccessCode";

// Meminta kode akses jika belum tersedia
function getAccessCode() {
    let accessCode = sessionStorage.getItem(ACCESS_CODE_KEY);

    if (!accessCode) {
        accessCode = prompt("Masukkan kode akses aplikasi:");

        if (!accessCode || !accessCode.trim()) {
            throw new Error("Kode akses diperlukan untuk membuka aplikasi.");
        }

        accessCode = accessCode.trim();

        sessionStorage.setItem(ACCESS_CODE_KEY, accessCode);
    }

    return accessCode;
}

// Membuat header autentikasi untuk backend
function getAccessHeaders() {
    return {
        "X-Access-Code": getAccessCode()
    };
}

// Data tugas aplikasi
let tasks = [];
let dataLoaded = false;
let saveQueue = Promise.resolve();
let isPersisting = false;

// Elemen HTML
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


// ==========================================
// INISIALISASI APLIKASI
// ==========================================

document.addEventListener("DOMContentLoaded", initializeApp);

async function initializeApp() {
    try {
        await loadTasksFromServer();

        dataLoaded = true;

        renderTasks();
        updateStats();

        console.log("Data tugas berhasil dimuat dari backend C.");
    } catch (error) {
        console.error("Gagal memuat data:", error);

        alert(
            "Gagal mengambil data dari backend C.\n\n" +
            "Pastikan server C sedang berjalan dan coba muat ulang halaman."
        );
    }
}


// ==========================================
// KOMUNIKASI DENGAN BACKEND C
// ==========================================

// Mengambil seluruh data tugas dari server
async function loadTasksFromServer() {
    const response = await fetch(API_URL, {
        method: "GET",
        headers: getAccessHeaders()
    });

    if (response.status === 401) {
        sessionStorage.removeItem(ACCESS_CODE_KEY);
        throw new Error("Kode akses tidak valid. Silakan muat ulang halaman.");
    }

    if (!response.ok) {
        throw new Error("HTTP Error: " + response.status);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
        throw new Error("Format data dari server tidak valid.");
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


// Membuat salinan data tugas
function cloneTasks() {
    return tasks.map(task => ({ ...task }));
}


// Menyimpan seluruh data tugas ke server
async function saveTasksToServer() {
    saveQueue = saveQueue
        .catch(() => {})
        .then(async () => {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...getAccessHeaders()
                },
                body: JSON.stringify(tasks)
            });

            if (response.status === 401) {
                sessionStorage.removeItem(ACCESS_CODE_KEY);
                throw new Error(
                    "Kode akses tidak valid. Silakan muat ulang halaman."
                );
            }

            if (!response.ok) {
                const responseText = await response.text();

                let errorMessage =
                    "Gagal menyimpan data. HTTP " + response.status;

                try {
                    const errorData = JSON.parse(responseText);

                    if (errorData.error) {
                        errorMessage = errorData.error;
                    }
                } catch {
                    // Gunakan pesan default.
                }

                throw new Error(errorMessage);
            }

            return true;
        });

    return saveQueue;
}


// Menyimpan perubahan dan memperbarui tampilan
async function persistChanges(previousTasks) {
    if (isPersisting) return;

    isPersisting = true;

    renderTasks();
    updateStats();

    try {
        await saveTasksToServer();

        console.log("Data tugas berhasil disimpan ke backend C.");
    } catch (error) {
        console.error("Gagal menyimpan data:", error);

        // Mengembalikan data sebelum perubahan
        if (previousTasks) {
            tasks = previousTasks;
        }

        renderTasks();
        updateStats();

        alert(
            "Perubahan belum berhasil disimpan ke server.\n\n" +
            error.message
        );
    } finally {
        isPersisting = false;
    }
}


// ==========================================
// FUNGSI DASAR
// ==========================================

// Membuat ID unik
function generateId() {
    if (globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }

    return Date.now().toString(36) +
        Math.random().toString(36).substring(2);
}


// Mendapatkan tanggal hari ini tanpa masalah zona waktu
function getToday() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// Menghitung sisa hari menuju deadline
function getDaysRemaining(deadline) {
    if (!deadline) return null;

    const today = getToday();

    const todayDate = new Date(today + "T00:00:00");
    const deadlineDate = new Date(deadline + "T00:00:00");

    return Math.round(
        (deadlineDate - todayDate) / (1000 * 60 * 60 * 24)
    );
}


// Memeriksa apakah tugas sudah melewati deadline
function isOverdue(task) {
    if (!task.deadline) return false;

    return task.deadline < getToday();
}


// Menghitung prioritas gabungan bobot dan deadline
function calculatePriority(task) {
    const daysRemaining = getDaysRemaining(task.deadline);

    let urgency;

    if (daysRemaining === null || daysRemaining >= 30) {
        urgency = 0;
    } else if (daysRemaining <= 0) {
        urgency = 100;
    } else {
        urgency = 100 - (daysRemaining / 30 * 100);
    }

    return (Number(task.weight) * 0.5) +
        (urgency * 0.5);
}


// Mengubah tanggal menjadi format yang mudah dibaca
function formatDate(dateString) {
    if (!dateString) return "-";

    const date = new Date(dateString + "T00:00:00");

    return date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}


// Menghindari HTML yang tidak diinginkan dari input pengguna
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}


// ==========================================
// TAMBAH DAN EDIT TUGAS
// ==========================================

taskForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!dataLoaded) {
        alert("Data belum berhasil dimuat dari server.");
        return;
    }

    if (isPersisting) return;

    const name = taskNameInput.value.trim();
    const deadline = deadlineInput.value;
    const weight = Number(weightInput.value);
    const description = descriptionInput.value.trim();

    if (!name || !deadline || !weightInput.value) {
        alert("Mohon lengkapi seluruh data tugas.");
        return;
    }

    if (!Number.isFinite(weight) || weight < 1 || weight > 100) {
        alert("Bobot tugas harus berada di antara 1 sampai 100.");
        return;
    }

    const previousTasks = cloneTasks();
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
        const nextOrder = tasks.length > 0
            ? Math.max(...tasks.map(task => task.manualOrder)) + 1
            : 0;

        tasks.push({
            id: generateId(),
            name: name,
            deadline: deadline,
            weight: weight,
            description: description,
            archived: false,
            manualOrder: nextOrder
        });
    }

    resetForm();

    await persistChanges(previousTasks);
});


// Mengisi form untuk mengedit tugas
function editTask(id) {
    if (isPersisting) return;

    const task = tasks.find(item => item.id === id);

    if (!task) return;

    if (task.archived) {
        alert("Pulihkan tugas dari arsip sebelum mengeditnya.");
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


// ==========================================
// HAPUS TUGAS
// ==========================================

async function deleteTask(id) {
    if (isPersisting) return;

    const task = tasks.find(item => item.id === id);

    if (!task) return;

    const confirmation = confirm(
        `Apakah Anda yakin ingin menghapus tugas "${task.name}"?`
    );

    if (!confirmation) return;

    const previousTasks = cloneTasks();

    tasks = tasks.filter(item => item.id !== id);

    await persistChanges(previousTasks);
}


// ==========================================
// ARSIP DAN PULIHKAN TUGAS
// ==========================================

async function archiveTask(id) {
    if (isPersisting) return;

    const task = tasks.find(item => item.id === id);

    if (!task) return;

    const previousTasks = cloneTasks();

    task.archived = true;

    await persistChanges(previousTasks);
}


async function restoreTask(id) {
    if (isPersisting) return;

    const task = tasks.find(item => item.id === id);

    if (!task) return;

    const previousTasks = cloneTasks();

    task.archived = false;

    await persistChanges(previousTasks);
}


// ==========================================
// MENGATUR URUTAN MANUAL
// ==========================================

async function moveTask(id, direction) {
    if (isPersisting) return;

    const activeTasks = tasks
        .filter(task => !task.archived)
        .sort((a, b) => a.manualOrder - b.manualOrder);

    const currentIndex = activeTasks.findIndex(
        task => task.id === id
    );

    if (currentIndex === -1) return;

    const targetIndex = currentIndex + direction;

    if (
        targetIndex < 0 ||
        targetIndex >= activeTasks.length
    ) {
        return;
    }

    const previousTasks = cloneTasks();

    const currentTask = activeTasks[currentIndex];
    const targetTask = activeTasks[targetIndex];

    const temporaryOrder = currentTask.manualOrder;

    currentTask.manualOrder = targetTask.manualOrder;
    targetTask.manualOrder = temporaryOrder;

    // Memilih mode manual setelah pemindahan
    sortSelect.value = "manual";

    await persistChanges(previousTasks);
}


// ==========================================
// PENGURUTAN TUGAS
// ==========================================

sortSelect.addEventListener("change", renderTasks);


function getSortedTasks(taskArray) {
    const sortedTasks = [...taskArray];

    switch (sortSelect.value) {
        case "deadline-asc":
            sortedTasks.sort((a, b) => {
                if (!a.deadline) return 1;
                if (!b.deadline) return -1;

                return a.deadline.localeCompare(b.deadline);
            });
            break;

        case "deadline-desc":
            sortedTasks.sort((a, b) => {
                if (!a.deadline) return 1;
                if (!b.deadline) return -1;

                return b.deadline.localeCompare(a.deadline);
            });
            break;

        case "weight-desc":
            sortedTasks.sort((a, b) =>
                b.weight - a.weight
            );
            break;

        case "weight-asc":
            sortedTasks.sort((a, b) =>
                a.weight - b.weight
            );
            break;

        case "priority":
            sortedTasks.sort((a, b) =>
                calculatePriority(b) - calculatePriority(a)
            );
            break;

        case "manual":
        default:
            sortedTasks.sort((a, b) =>
                a.manualOrder - b.manualOrder
            );
            break;
    }

    return sortedTasks;
}


// ==========================================
// MENAMPILKAN TUGAS
// ==========================================

function renderTasks() {
    const activeTasks = tasks.filter(task => !task.archived);
    const archivedTasks = tasks.filter(task => task.archived);

    const sortedActiveTasks = getSortedTasks(activeTasks);

    taskList.innerHTML = "";

    if (sortedActiveTasks.length === 0) {
        emptyMessage.hidden = false;
    } else {
        emptyMessage.hidden = true;

        sortedActiveTasks.forEach((task, index) => {
            taskList.appendChild(
                createTaskElement(task, index, sortedActiveTasks.length)
            );
        });
    }

    renderArchive(archivedTasks);
}


// Membuat elemen kartu tugas
function createTaskElement(task, index, total) {
    const element = document.createElement("div");

    element.className = "task-card";

    const overdue = isOverdue(task);
    const priority = calculatePriority(task);
    const daysRemaining = getDaysRemaining(task.deadline);

    let deadlineInfo;

    if (overdue) {
        deadlineInfo = `
            <span class="overdue-warning">
                Melebihi Deadline
            </span>
        `;
    } else if (daysRemaining === 0) {
        deadlineInfo = `
            <span class="deadline-warning">
                Deadline Hari Ini
            </span>
        `;
    } else {
        deadlineInfo = `
            <span class="deadline-normal">
                ${daysRemaining} hari lagi
            </span>
        `;
    }

    const description = task.description
        ? `
            <p class="task-description">
                ${escapeHTML(task.description)}
            </p>
        `
        : "";

    const moveButtons = sortSelect.value === "manual"
        ? `
            <button
                type="button"
                class="btn-move"
                data-action="move-up"
                data-id="${escapeHTML(task.id)}"
                ${index === 0 ? "disabled" : ""}
                title="Pindahkan ke atas"
            >↑</button>

            <button
                type="button"
                class="btn-move"
                data-action="move-down"
                data-id="${escapeHTML(task.id)}"
                ${index === total - 1 ? "disabled" : ""}
                title="Pindahkan ke bawah"
            >↓</button>
        `
        : "";

    element.innerHTML = `
        <div class="task-header">
            <h3 class="task-name">
                ${escapeHTML(task.name)}
                ${deadlineInfo}
            </h3>
        </div>

        <div class="task-details">
            <p>
                <strong>Deadline:</strong>
                ${formatDate(task.deadline)}
            </p>

            <p>
                <strong>Bobot:</strong>
                ${task.weight}/100
            </p>

            <p>
                <strong>Prioritas:</strong>
                ${priority.toFixed(1)}/100
            </p>

            ${description}
        </div>

        <div class="task-actions">
            ${moveButtons}

            <button
                type="button"
                class="btn-edit"
                data-action="edit"
                data-id="${escapeHTML(task.id)}"
            >Edit</button>

            <button
                type="button"
                class="btn-archive"
                data-action="archive"
                data-id="${escapeHTML(task.id)}"
            >Arsipkan</button>

            <button
                type="button"
                class="btn-delete"
                data-action="delete"
                data-id="${escapeHTML(task.id)}"
            >Hapus</button>
        </div>
    `;

    return element;
}


// ==========================================
// MENAMPILKAN ARSIP
// ==========================================

function renderArchive(archivedTasks) {
    archiveList.innerHTML = "";

    if (archivedTasks.length === 0) {
        emptyArchive.hidden = false;
        return;
    }

    emptyArchive.hidden = true;

    const sortedArchive = [...archivedTasks].sort(
        (a, b) => a.manualOrder - b.manualOrder
    );

    sortedArchive.forEach(task => {
        const element = document.createElement("div");

        element.className = "task-card archived-task";

        element.innerHTML = `
            <div class="task-header">
                <h3 class="task-name">
                    ${escapeHTML(task.name)}
                </h3>
            </div>

            <div class="task-details">
                <p>
                    <strong>Deadline:</strong>
                    ${formatDate(task.deadline)}
                </p>

                <p>
                    <strong>Bobot:</strong>
                    ${task.weight}/100
                </p>

                ${
                    task.description
                        ? `<p class="task-description">
                            ${escapeHTML(task.description)}
                           </p>`
                        : ""
                }
            </div>

            <div class="task-actions">
                <button
                    type="button"
                    class="btn-restore"
                    data-action="restore"
                    data-id="${escapeHTML(task.id)}"
                >Pulihkan</button>

                <button
                    type="button"
                    class="btn-delete"
                    data-action="delete"
                    data-id="${escapeHTML(task.id)}"
                >Hapus</button>
            </div>
        `;

        archiveList.appendChild(element);
    });
}


// ==========================================
// EVENT LISTENER TOMBOL TUGAS
// ==========================================

// Menggunakan event delegation agar tombol tetap
// berfungsi setelah kartu tugas dirender ulang.
function handleTaskAction(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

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


// ==========================================
// STATISTIK TUGAS
// ==========================================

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
