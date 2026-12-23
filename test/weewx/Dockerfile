# Reproducible weewx test environment (simulator station, fixed test data in US units).
FROM python:3.12-slim

ENV TZ=Europe/Vienna PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends tzdata locales \
 && sed -i 's/^# *de_AT.UTF-8/de_AT.UTF-8/' /etc/locale.gen && locale-gen \
 && rm -rf /var/lib/apt/lists/*

ARG WEEWX_VERSION=5.*
RUN pip install --no-cache-dir "weewx==${WEEWX_VERSION}" ephem PyMySQL

RUN weectl station create /data --no-prompt \
      --driver=weewx.drivers.simulator \
      --location="Exampleton" \
      --altitude=430,meter --latitude=47.8 --longitude=13.04 \
      --units=us --register=n

COPY configure.py /opt/test/
RUN python /opt/test/configure.py /data/weewx.conf

# Create the test database once while building (the layer stays cached while seed.py is unchanged)
COPY seed.py /opt/test/
RUN python /opt/test/seed.py /data/weewx.conf

# The extension climate_extremes is mounted by docker-compose (neighbouring repo)
COPY run.sh /opt/test/
RUN chmod +x /opt/test/run.sh

WORKDIR /data
ENTRYPOINT ["/opt/test/run.sh"]
