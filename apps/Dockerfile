FROM busybox

RUN mkdir -p /www/app/modules

# The site server reads this volume as uid 10001. npm packages can ship
# owner-only assets that work in the build container but fail over HTTP.

COPY app /app/
COPY boards /app/modules/boards
COPY documents /app/modules/documents
COPY projects /app/modules/projects
COPY tasks /app/modules/tasks
COPY task /app/modules/task
COPY profile /app/modules/profile
COPY settings /app/modules/settings
COPY messenger /app/modules/messenger
COPY todos /app/modules/todos
COPY dashboard /app/modules/dashboard
COPY timeline /app/modules/timeline
COPY search /app/modules/search

RUN chmod -R a+rX /app
ENTRYPOINT ["sh", "-ec", "umask 022; test -s /app/browser/ngsw.json; cp -R /app/. /www/app/"]
