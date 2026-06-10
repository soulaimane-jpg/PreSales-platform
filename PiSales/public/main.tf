terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

# CHANGE THESE VALUES
variable "project_id" {
  default = "your-project-id"  # ← CHANGE THIS
}

variable "region" {
  default = "us-central1"
}

variable "db_password" {
  default = "ChangeMe123!"  # ← CHANGE THIS
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# ===== COMPUTE INSTANCES =====

resource "google_compute_instance" "vm1" {
  name         = "web-server-1"
  machine_type = "e2-micro"
  zone         = "us-central1-a"

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-11"
    }
  }

  network_interface {
    network = "default"
    access_config {}
  }

  metadata_startup_script = <<-EOF
    #!/bin/bash
    apt-get update
    apt-get install -y apache2
    echo "<h1>Server 1</h1>" > /var/www/html/index.html
  EOF

  tags = ["http-server"]
}

resource "google_compute_instance" "vm2" {
  name         = "web-server-2"
  machine_type = "e2-micro"
  zone         = "us-central1-a"

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-11"
    }
  }

  network_interface {
    network = "default"
    access_config {}
  }

  metadata_startup_script = <<-EOF
    #!/bin/bash
    apt-get update
    apt-get install -y apache2
    echo "<h1>Server 2</h1>" > /var/www/html/index.html
  EOF

  tags = ["http-server"]
}

# ===== FIREWALL =====

resource "google_compute_firewall" "http" {
  name    = "allow-http"
  network = "default"

  allow {
    protocol = "tcp"
    ports    = ["80"]
  }

  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["http-server"]
}

# ===== LOAD BALANCER =====

resource "google_compute_health_check" "http" {
  name = "http-health-check"
  http_health_check {
    port = 80
  }
}

resource "google_compute_instance_group" "webservers" {
  name = "webserver-group"
  zone = "us-central1-a"

  instances = [
    google_compute_instance.vm1.self_link,
    google_compute_instance.vm2.self_link,
  ]

  named_port {
    name = "http"
    port = "80"
  }
}

resource "google_compute_backend_service" "default" {
  name          = "web-backend"
  health_checks = [google_compute_health_check.http.id]

  backend {
    group = google_compute_instance_group.webservers.self_link
  }
}

resource "google_compute_url_map" "default" {
  name            = "web-url-map"
  default_service = google_compute_backend_service.default.id
}

resource "google_compute_target_http_proxy" "default" {
  name    = "http-proxy"
  url_map = google_compute_url_map.default.id
}

resource "google_compute_global_forwarding_rule" "default" {
  name       = "http-lb"
  target     = google_compute_target_http_proxy.default.id
  port_range = "80"
}

# ===== CLOUD SQL =====

resource "google_sql_database_instance" "main" {
  name             = "mysql-instance"
  database_version = "MYSQL_8_0"
  region           = var.region

  settings {
    tier = "db-f1-micro"

    ip_configuration {
      ipv4_enabled = true
      authorized_networks {
        name  = "all"
        value = "0.0.0.0/0"
      }
    }
  }

  deletion_protection = false
}

resource "google_sql_database" "database" {
  name     = "mydb"
  instance = google_sql_database_instance.main.name
}

resource "google_sql_user" "user" {
  name     = "dbuser"
  instance = google_sql_database_instance.main.name
  password = var.db_password
}

# ===== OUTPUTS =====

output "load_balancer_ip" {
  value = google_compute_global_forwarding_rule.default.ip_address
}

output "vm1_ip" {
  value = google_compute_instance.vm1.network_interface[0].access_config[0].nat_ip
}

output "vm2_ip" {
  value = google_compute_instance.vm2.network_interface[0].access_config[0].nat_ip
}

output "cloud_sql_ip" {
  value = google_sql_database_instance.main.public_ip_address
}

output "database_connection" {
  value = "mysql -h ${google_sql_database_instance.main.public_ip_address} -u dbuser -p"
}
