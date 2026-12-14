
#include "mongoose.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define PORT "http://0.0.0.0:8000"
#define TASKS_FILE "backend/tasks.json"
#define MAX_JSON_SIZE (1024 * 1024)

// Membaca isi file tasks.json
static char *read_tasks_file(void) {
    FILE *file = fopen(TASKS_FILE, "rb");

    if (file == NULL) {
        return NULL;
    }

    if (fseek(file, 0, SEEK_END) != 0) {
        fclose(file);
        return NULL;
    }

    long file_size = ftell(file);

    if (file_size < 0 || file_size > MAX_JSON_SIZE) {
        fclose(file);
        return NULL;
    }

    rewind(file);

    char *buffer = malloc((size_t) file_size + 1);

    if (buffer == NULL) {
        fclose(file);
        return NULL;
    }

    size_t bytes_read = fread(buffer, 1, (size_t) file_size, file);

    if (bytes_read != (size_t) file_size) {
        free(buffer);
        fclose(file);
        return NULL;
    }

    buffer[bytes_read] = '\0';
    fclose(file);

    return buffer;
}

// Mengirim respons JSON
static void send_json(
    struct mg_connection *connection,
    int status,
    const char *body
) {
    mg_http_reply(
        connection,
        status,
        "Content-Type: application/json\r\n",
        "%s",
        body
    );
}

// Mengambil seluruh data tugas
static void get_tasks(struct mg_connection *connection) {
    char *data = read_tasks_file();

    if (data == NULL) {
        send_json(
            connection,
            500,
            "{\"error\":\"Gagal membaca tasks.json\"}"
        );
        return;
    }

    send_json(connection, 200, data);

    free(data);
}

// Menyimpan seluruh data tugas
static void save_tasks(
    struct mg_connection *connection,
    struct mg_http_message *message
) {
    // Memeriksa ukuran data
    if (message->body.len > MAX_JSON_SIZE) {
        send_json(
            connection,
            413,
            "{\"error\":\"Ukuran data terlalu besar\"}"
        );
        return;
    }

    // Memeriksa apakah body berupa JSON array
    if (message->body.len < 2 ||
        message->body.buf[0] != '[' ||
        message->body.buf[message->body.len - 1] != ']') {

        send_json(
            connection,
            400,
            "{\"error\":\"Format JSON harus berupa array\"}"
        );
        return;
    }

    FILE *file = fopen(TASKS_FILE, "wb");

    if (file == NULL) {
        send_json(
            connection,
            500,
            "{\"error\":\"Gagal membuka tasks.json untuk ditulis\"}"
        );
        return;
    }

    size_t written = fwrite(
        message->body.buf,
        1,
        message->body.len,
        file
    );

    fclose(file);

    if (written != message->body.len) {
        send_json(
            connection,
            500,
            "{\"error\":\"Gagal menyimpan data tugas\"}"
        );
        return;
    }

    send_json(
        connection,
        200,
        "{\"message\":\"Data tugas berhasil disimpan\"}"
    );
}

// Membandingkan URI secara langsung
static int uri_matches(struct mg_str uri, const char *path) {
    size_t length = strlen(path);

    return uri.len == length &&
           memcmp(uri.buf, path, length) == 0;
}

// Membandingkan metode HTTP
static int method_matches(
    struct mg_str method,
    const char *expected
) {
    size_t length = strlen(expected);

    return method.len == length &&
           memcmp(method.buf, expected, length) == 0;
}

// Menangani setiap permintaan HTTP
static void event_handler(
    struct mg_connection *connection,
    int event,
    void *event_data
) {
    if (event != MG_EV_HTTP_MSG) {
        return;
    }

    struct mg_http_message *message =
        (struct mg_http_message *) event_data;

    printf(
        "Request diterima: %.*s %.*s\n",
        (int) message->method.len,
        message->method.buf,
        (int) message->uri.len,
        message->uri.buf
    );

    // GET /api/tasks
    if (uri_matches(message->uri, "/api/tasks")) {

        if (method_matches(message->method, "GET")) {
            printf("GET /api/tasks berhasil dikenali\n");

            get_tasks(connection);
            return;
        }

        // POST /api/tasks
        if (method_matches(message->method, "POST")) {
            printf("POST /api/tasks berhasil dikenali\n");

            save_tasks(connection, message);
            return;
        }

        send_json(
            connection,
            405,
            "{\"error\":\"Method tidak diizinkan\"}"
        );
        return;
    }

    // GET /api/hello
    if (uri_matches(message->uri, "/api/hello")) {

        if (method_matches(message->method, "GET")) {
            send_json(
                connection,
                200,
                "{\"message\":\"Backend C berhasil berjalan\"}"
            );
            return;
        }
    }

    // Endpoint API yang tidak ditemukan
    if (message->uri.len >= 5 &&
        memcmp(message->uri.buf, "/api/", 5) == 0) {

        send_json(
            connection,
            404,
            "{\"error\":\"Endpoint API tidak ditemukan\"}"
        );
        return;
    }

    // Menyajikan file HTML, CSS, dan JavaScript
    struct mg_http_serve_opts options = {
        .root_dir = "frontend"
    };

    mg_http_serve_dir(connection, message, &options);
}

// Fungsi utama
int main(void) {
    struct mg_mgr manager;

    mg_mgr_init(&manager);

    printf("====================================\n");
    printf(" PROGRAM SKALA PRIORITAS TUGAS\n");
    printf(" Backend C Server\n");
    printf("====================================\n");

    struct mg_connection *connection =
        mg_http_listen(&manager, PORT, event_handler, NULL);

    if (connection == NULL) {
        printf("Gagal menjalankan server!\n");
        mg_mgr_free(&manager);
        return 1;
    }

    printf("Server berhasil dijalankan!\n");
    printf("Alamat: http://localhost:8000\n");
    printf("Frontend: http://localhost:8000\n");
    printf("API: http://localhost:8000/api/tasks\n");
    printf("Tekan Ctrl+C untuk menghentikan server.\n");

    for (;;) {
        mg_mgr_poll(&manager, 1000);
    }

    mg_mgr_free(&manager);

    return 0;
}
