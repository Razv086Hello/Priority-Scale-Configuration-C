
#include "mongoose.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define DEFAULT_PORT "8000"
#define TASKS_FILE "backend/tasks.json"
#define MAX_JSON_SIZE (1024 * 1024)


/* ==========================================
   MEMBUAT FILE DATA JIKA BELUM ADA
========================================== */

static int ensure_tasks_file(void) {
    FILE *file = fopen(TASKS_FILE, "rb");

    if (file != NULL) {
        fclose(file);
        return 1;
    }

    file = fopen(TASKS_FILE, "wb");

    if (file == NULL) {
        return 0;
    }

    fputs("[]\n", file);

    fclose(file);

    return 1;
}


/* ==========================================
   MEMBACA FILE TASKS.JSON
========================================== */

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

    size_t bytes_read = fread(
        buffer,
        1,
        (size_t) file_size,
        file
    );

    if (bytes_read != (size_t) file_size) {
        free(buffer);
        fclose(file);
        return NULL;
    }

    buffer[bytes_read] = '\0';

    fclose(file);

    return buffer;
}


/* ==========================================
   MENGIRIM RESPONS JSON
========================================== */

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


/* ==========================================
   GET TASKS
========================================== */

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


/* ==========================================
   SAVE TASKS
========================================== */

static void save_tasks(
    struct mg_connection *connection,
    struct mg_http_message *message
) {
    if (message->body.len > MAX_JSON_SIZE) {
        send_json(
            connection,
            413,
            "{\"error\":\"Ukuran data terlalu besar\"}"
        );

        return;
    }

    // Memastikan data berbentuk JSON array.
    if (
        message->body.len < 2 ||
        message->body.buf[0] != '[' ||
        message->body.buf[message->body.len - 1] != ']'
    ) {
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
            "{\"error\":\"Gagal membuka tasks.json\"}"
        );

        return;
    }

    size_t written = fwrite(
        message->body.buf,
        1,
        message->body.len,
        file
    );

    int close_result = fclose(file);

    if (
        written != message->body.len ||
        close_result != 0
    ) {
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


/* ==========================================
   MEMBANDINGKAN URI
========================================== */

static int uri_matches(
    struct mg_str uri,
    const char *path
) {
    size_t length = strlen(path);

    return (
        uri.len == length &&
        memcmp(uri.buf, path, length) == 0
    );
}


/* ==========================================
   MEMBANDINGKAN HTTP METHOD
========================================== */

static int method_matches(
    struct mg_str method,
    const char *expected
) {
    size_t length = strlen(expected);

    return (
        method.len == length &&
        memcmp(method.buf, expected, length) == 0
    );
}


/* ==========================================
   HTTP EVENT HANDLER
========================================== */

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
        "Request: %.*s %.*s\n",
        (int) message->method.len,
        message->method.buf,
        (int) message->uri.len,
        message->uri.buf
    );


    // GET dan POST /api/tasks
    if (uri_matches(message->uri, "/api/tasks")) {

        if (method_matches(message->method, "GET")) {
            get_tasks(connection);
            return;
        }

        if (method_matches(message->method, "POST")) {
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

        send_json(
            connection,
            405,
            "{\"error\":\"Method tidak diizinkan\"}"
        );

        return;
    }


    // Endpoint API tidak ditemukan
    if (
        message->uri.len >= 5 &&
        memcmp(message->uri.buf, "/api/", 5) == 0
    ) {
        send_json(
            connection,
            404,
            "{\"error\":\"Endpoint API tidak ditemukan\"}"
        );

        return;
    }


    // Menyajikan HTML, CSS, dan JavaScript
    struct mg_http_serve_opts options = {
        .root_dir = "frontend"
    };

    mg_http_serve_dir(
        connection,
        message,
        &options
    );
}


/* ==========================================
   MAIN PROGRAM
========================================== */

int main(void) {
    struct mg_mgr manager;

    // Membaca PORT dari environment.
    // Jika tidak tersedia, gunakan port 8000.
    const char *port = getenv("PORT");

    if (port == NULL || port[0] == '\0') {
        port = DEFAULT_PORT;
    }

    char listen_address[128];

    snprintf(
        listen_address,
        sizeof(listen_address),
        "http://0.0.0.0:%s",
        port
    );

    setvbuf(stdout, NULL, _IOLBF, 0);

    printf("====================================\n");
    printf(" PROGRAM SKALA PRIORITAS TUGAS\n");
    printf(" Backend C Server\n");
    printf("====================================\n");


    if (!ensure_tasks_file()) {
        printf("Gagal membuat atau membuka tasks.json!\n");
        return 1;
    }


    mg_mgr_init(&manager);

    struct mg_connection *connection = mg_http_listen(
        &manager,
        listen_address,
        event_handler,
        NULL
    );

    if (connection == NULL) {
        printf("Gagal menjalankan server!\n");

        mg_mgr_free(&manager);

        return 1;
    }

    printf("Server berhasil dijalankan!\n");
    printf("Port: %s\n", port);
    printf("Alamat lokal: http://localhost:%s\n", port);
    printf("API: /api/tasks\n");
    printf("Tekan Ctrl+C untuk menghentikan server.\n");


    for (;;) {
        mg_mgr_poll(&manager, 1000);
    }


    mg_mgr_free(&manager);

    return 0;
}
