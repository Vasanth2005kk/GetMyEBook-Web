# -*- coding: utf-8 -*-
"""
Render tests for the redesigned admin panel.

Every admin page is requested through the real Flask routes as an admin user and
checked for:
  * HTTP 200 and the admin shell (sidebar, top bar, admin.css / admin.js),
  * every element id the legacy JavaScript (main.js, table.js, awsAdminPanel.js)
    binds to, so no existing behaviour is lost,
  * the public site still using the original header (no admin shell).

Runs against the configured PostgreSQL database (DATABASE_URL from .env); a
temporary admin and a temporary non-admin user are created and removed again.
Skipped when the database is not reachable.
"""

import os
import re

import pytest

PASSWORD = "Admin-UI-test-Passw0rd!"


def _db_available():
    try:
        import psycopg2
        from dotenv import load_dotenv
        load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))
        url = os.environ.get("DATABASE_URL", "").replace("postgresql+psycopg2", "postgresql")
        if not url:
            return False
        psycopg2.connect(url, connect_timeout=3).close()
        return True
    except Exception:
        return False


pytestmark = pytest.mark.skipif(not _db_available(), reason="PostgreSQL database not reachable")


@pytest.fixture(scope="module")
def env():
    import cps
    app = cps.create_app()
    app.config.update(TESTING=True, WTF_CSRF_ENABLED=False)
    # same blueprints cps.main.main() registers before starting the web server
    from cps.web import web
    from cps.admin import admi
    from cps.editbooks import editbook
    from cps.about import about
    from cps.search import search
    from cps.shelf import shelf
    from cps.tasks_status import tasks
    from cps.jinjia import jinjia
    from cps.error_handler import init_errorhandler
    init_errorhandler()
    for bp in (search, tasks, web, jinjia, about, shelf, admi, editbook):
        app.register_blueprint(bp)
    from cps import ub, constants, limiter
    if limiter:
        limiter.enabled = False

    from werkzeug.security import generate_password_hash
    roles = {
        "adminui_admin": constants.ROLE_ADMIN | constants.ROLE_UPLOAD | constants.ROLE_EDIT
        | constants.ROLE_DELETE_BOOKS | constants.ROLE_DOWNLOAD | constants.ROLE_VIEWER,
        "adminui_reader": constants.ROLE_DOWNLOAD | constants.ROLE_VIEWER,
    }
    users = {}
    for name, role in roles.items():
        ub.session.query(ub.User).filter(ub.User.name == name).delete()
        user = ub.User(name=name, email=name + "@example.invalid", role=role,
                       password=generate_password_hash(PASSWORD))
        ub.session.add(user)
        ub.session.commit()
        users[name] = user.id

    yield {"app": app, "users": users}

    ub.session.rollback()
    ub.session.query(ub.User_Sessions).filter(ub.User_Sessions.user_id.in_(list(users.values()))).delete(
        synchronize_session=False)
    ub.session.query(ub.User).filter(ub.User.id.in_(list(users.values()))).delete(synchronize_session=False)
    ub.session.commit()
    cps.updater_thread.stop()
    cps.web_server.shutdown_scheduler()


def client_for(env, name):
    client = env["app"].test_client()
    resp = client.post("/login", data={"username": name, "password": PASSWORD})
    assert resp.status_code == 302, "login failed for " + name
    return client


def ids_in(html):
    return set(re.findall(r'\sid="([^"]+)"', html))


SHELL_IDS = {"adm-sidebar", "adm-sidebar-toggle", "adm-theme-toggle", "adm-user-btn", "adm-user-menu",
             "adm-locale", "page-loader", "adm-content"}

# element ids legacy JavaScript binds to, per page
PAGES = {
    "/admin/view": {"table_user", "admin_user_table", "admin_new_user", "admin_edit_email", "db_config",
                    "basic_config", "view_config", "logfile", "debug", "restart_database", "admin_restart",
                    "admin_stop", "update_table", "current_version", "RestartDialog", "ShutdownDialog",
                    "StatusDialog", "restart", "shutdown", "spinner", "spinner2", "DialogHeader",
                    "DialogContent", "DialogFinished", "GeneralChangeModal", "adm-stat-storage"},
    "/admin/usertable": {"user-table", "user_delete_selection", "back", "GeneralDeleteModal",
                         "GeneralChangeModal", "restrictModal"},
    "/admin/user/new": {"name", "email", "password", "kindle_mail", "user_submit", "back"},
    "/admin/dbconfig": {"config_calibre_dir", "db_submit", "fileModal", "InvalidDialog", "GeneralChangeModal"},
    "/admin/config": {"config_submit", "config_back", "config_port", "fileModal", "spinning_success"},
    "/admin/viewconfig": {"restrictModal"},
    "/admin/mailsettings": {"mail_server", "mail_port", "mail_from", "email_back"},
    "/admin/scheduledtasks": {"schedule_start_time", "schedule_duration", "email_back"},
    "/admin/logfile": {"log_group", "renderer"},
    "/admin/forum-panel/": {"forum-table"},
    "/admin/comments-panel": {"comments-table", "applyFilters", "clearFilters", "filterDate", "filterBook",
                              "filterUser"},
    "/admin/aws-s3": {"aws-cred-form", "aws_access_key_id", "aws_secret_access_key", "aws_default_region",
                      "aws_default_output_format", "aws_bucket_name", "btn-aws-test", "btn-aws-save",
                      "aws-service-toggle", "aws-toggle-status", "aws-toggle-hint", "s3-info-loading",
                      "s3-info-error", "s3-info-content", "s3-bucket-name", "s3-total-objects",
                      "s3-storage-used", "s3-free-storage-card", "s3-free-storage", "s3-expiring",
                      "s3-storage-panel", "s3-storage-state", "s3-stored-count", "btn-aws-sync",
                      "aws-toast-container"},
}


@pytest.mark.parametrize("url", sorted(PAGES))
def test_admin_page_renders_in_shell(env, url):
    client = client_for(env, "adminui_admin")
    resp = client.get(url)
    assert resp.status_code == 200, url
    html = resp.get_data(as_text=True)
    assert "adm-body" in html and "css/admin.css" in html and "js/admin.js" in html
    # the public header must not be rendered inside the admin shell
    assert "new-header-wrapper" not in html
    found = ids_in(html)
    missing = (SHELL_IDS | PAGES[url]) - found
    assert not missing, "{} is missing ids: {}".format(url, sorted(missing))


# Duplicates that come from upstream Calibre-Web markup (user_table.html lists one column twice and
# restrict_modal reuses id="id"); table.js relies on that markup, so it is left as is.
KNOWN_UPSTREAM_DUPLICATES = {"id", "false_sidebar_read_and_unread"}


@pytest.mark.parametrize("url", sorted(PAGES))
def test_admin_page_has_unique_ids(env, url):
    html = client_for(env, "adminui_admin").get(url).get_data(as_text=True)
    ids = re.findall(r'\sid="([^"{}]+)"', html)
    dupes = sorted({i for i in ids if ids.count(i) > 1} - KNOWN_UPSTREAM_DUPLICATES)
    assert not dupes, "{} has duplicate ids: {}".format(url, dupes)


def test_edit_user_page(env):
    client = client_for(env, "adminui_admin")
    uid = env["users"]["adminui_reader"]
    html = client.get("/admin/user/{}".format(uid)).get_data(as_text=True)
    assert "adm-body" in html
    assert {"user_submit", "btndeluser", "back", "admin_role", "GeneralDeleteModal"} <= ids_in(html)


def test_upload_form_available_in_shell(env):
    html = client_for(env, "adminui_admin").get("/admin/view").get_data(as_text=True)
    from cps import config
    if config.config_uploading:
        assert {"form-upload", "btn-upload", "btn-upload2"} <= ids_in(html)


def test_public_pages_keep_original_layout(env):
    client = client_for(env, "adminui_admin")
    html = client.get("/").get_data(as_text=True)
    assert "new-header-wrapper" in html
    assert "adm-body" not in html and "css/admin.css" not in html
    # the profile page shares user_edit.html but stays in the public layout
    html = client.get("/me").get_data(as_text=True)
    assert "adm-body" not in html and "new-header-wrapper" in html


def test_non_admin_cannot_reach_admin(env):
    client = client_for(env, "adminui_reader")
    assert client.get("/admin/view").status_code == 403
    assert client.get("/admin/aws-s3").status_code in (302, 403)
