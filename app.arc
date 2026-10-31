@app
openclaw-mcp

@http
get /
post /mcp
options /mcp
get /worker/next
post /worker/tasks/:id/result
options /*

@tables
tasks
  id *String
  ttl TTL

@tables-indexes
tasks
  status *String
  createdOn **String
  name byStatus

@aws
profile pacificapps
region us-west-2
architecture arm64
timeout 60

@sandbox
ports
  http 8817
