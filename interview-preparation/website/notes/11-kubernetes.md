# K. Kubernetes

## Must-Know

### Kubernetes Architecture: Control Plane & Worker Nodes --- Must-Know

**Core Concept**
- **Declarative Desired State:** You declare *what* you want in YAML (e.g., "run 3 replicas of `partner-api`"); Kubernetes controllers continuously watch actual state and reconcile it toward desired state.
- **Control Plane (The Brain):**
  - **kube-apiserver:** Front door for all `kubectl` and internal component requests; validates and persists state to `etcd`.
  - **etcd:** Distributed key-value store holding all cluster state and config (only `kube-apiserver` talks to it).
  - **kube-scheduler:** Picks which Worker Node has enough CPU/memory/affinity to run newly created unscheduled Pods.
  - **kube-controller-manager:** Runs reconciliation loops (e.g., Deployment controller, Node controller) to maintain desired counts.
- **Worker Nodes (Where Apps Run):**
  - **kubelet:** Node agent that talks to the API Server, pulls images via the **Container Runtime** (`containerd`), starts containers, and runs health probes.
  - **kube-proxy:** Maintains network rules (`iptables`/`IPVS`) on each node so Service virtual IPs route to healthy Pod IPs.

**Example**
```text
+-------------------------------------------------------------------+
|                         CONTROL PLANE                             |
|                                                                   |
|   kubectl / CI ---> [ kube-apiserver ] <---> [ etcd (Cluster DB) ]|
|                         ^          ^                              |
|                         |          |                              |
|             [ kube-scheduler ]  [ kube-controller-manager ]       |
+-------------------------|-----------------------------------------+
                          | watch / schedule
+-------------------------v-----------------------------------------+
|                          WORKER NODE                              |
|   [ kubelet ] ---> [ containerd ] ---> [ Pod (Go API) ]           |
|   [ kube-proxy ] (routes Service VIP -> Pod IP)                   |
+-------------------------------------------------------------------+
```

**Interview Angle**
- What happens step-by-step when you run `kubectl apply -f deployment.yaml`? (`kubectl` -> `kube-apiserver` authenticates/validates & writes to `etcd` -> Deployment controller creates ReplicaSet -> ReplicaSet controller creates Pod objects -> `kube-scheduler` assigns Pods to Nodes -> `kubelet` on each Node pulls image and starts containers.)
- What happens if `kube-apiserver` goes down temporarily? (Existing running Pods keep serving traffic normally, but no new scheduling, scaling, or `kubectl` changes can happen until it recovers.)

**Common Pitfall**
- Thinking `kube-scheduler` actually starts containers—it only assigns `Pod.spec.nodeName`; `kubelet` on that node starts the container.

### Pods, ReplicaSets & Deployments --- Must-Know

**Core Concept**
- **Pod:** Smallest deployable unit in Kubernetes—a wrapper around 1 (usually) or more tightly coupled containers sharing the same IP address, network namespace (`localhost`), and mounted volumes. Pod IPs are **ephemeral** (replaced on restart).
- **ReplicaSet:** Ensures a specified number of identical Pod replicas are running at any time (replaces crashed or deleted Pods).
- **Deployment:** Manages ReplicaSets to provide **rolling updates** (zero-downtime gradual replacement) and **instant rollbacks** (`kubectl rollout undo`) by keeping old ReplicaSets scaled to 0.

**Example**
```text
[ Deployment: partner-api ]
       │ manages
       ├──▶ [ ReplicaSet v2 (active: 3 Pods) ] ──▶ Pod1, Pod2, Pod3
       └──▶ [ ReplicaSet v1 (history: 0 Pods) ]  (kept for fast rollback)
```
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: partner-api
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  selector:
    matchLabels: { app: partner-api }
  template:
    metadata:
      labels: { app: partner-api }
    spec:
      containers:
        - name: api
          image: ghcr.io/org/partner-api:sha-9f3a1c
          ports: [{ containerPort: 8080 }]
```

**Interview Angle**
- Why do we create a **Deployment** instead of creating Pods or ReplicaSets directly? (Bare Pods aren't rescheduled if a node dies; ReplicaSets don't support rolling updates or versioned rollbacks.)
- What do `maxUnavailable: 0` and `maxSurge: 1` mean during a rolling update? (Kubernetes starts 1 new Pod and waits for it to pass `readinessProbe` *before* terminating an old Pod, preserving full capacity.)

**Common Pitfall**
- Using `:latest` image tags with `imagePullPolicy: IfNotPresent`—nodes may run stale cached images and rollbacks become non-deterministic.

### Services & Networking: ClusterIP, NodePort, LoadBalancer, CoreDNS --- Must-Know

**Core Concept**
- **Why Services Exist:** Pod IPs change whenever Pods restart or scale. A **Service** gives a stable virtual IP (VIP) and DNS name (`<svc>.<namespace>.svc.cluster.local`) that load-balances across healthy Pods matching its `selector` labels.
- **CoreDNS & Endpoints:** CoreDNS resolves Service names to ClusterIPs; the Endpoints/EndpointSlice controller watches matching **ready** Pods and updates `kube-proxy` rules automatically.
- **Service Types:**
  - **ClusterIP (default):** Internal-only IP reachable inside the cluster (used for microservice-to-microservice, DB, Redis).
  - **NodePort:** Exposes a static port (`30000–32767`) on every Worker Node's IP forwarding to the ClusterIP.
  - **LoadBalancer:** Provisions a cloud load balancer (e.g., AWS NLB/ALB) routing external traffic -> NodePort -> ClusterIP -> Pods.

**Example**
```text
Client Pod ──▶ CoreDNS ("partner-svc" -> 10.96.12.5)
                    │
                    ▼
           [ Service: partner-svc (ClusterIP 10.96.12.5) ]
             selector: app=partner-api
                    │ kube-proxy load-balances (ready Pods only)
         ┌──────────┼──────────┐
         ▼          ▼          ▼
     Pod (10.1.0.4) Pod (10.1.0.5)  [Pod (10.1.0.6) - NOT ready -> excluded]
```

**Interview Angle**
- How does a Service know not to send traffic to a Pod that is still booting or shutting down? (Only Pods passing their `readinessProbe` are added to the Service's active Endpoints/EndpointSlices.)
- What is a **Headless Service** (`clusterIP: None`)? (Returns the individual Pod IPs directly via DNS instead of a single VIP—used by StatefulSets, Kafka brokers, and client-side gRPC load balancing.)

**Common Pitfall**
- Exposing internal services as `LoadBalancer` instead of `ClusterIP`, unnecessarily creating public cloud load balancers and expanding attack surface.

### Ingress & Load Balancing --- Must-Know

**Core Concept**
- **L7 HTTP/HTTPS Routing:** A **Service** operates at L4 (TCP/UDP) and doesn't understand URLs or hostnames. **Ingress** defines L7 routing rules (host-based `api.example.com`, path-based `/v1/partners` vs `/v1/reports`) and TLS termination.
- **Ingress Resource vs. Ingress Controller:** The `Ingress` YAML is just a config object; it does nothing unless an **Ingress Controller** (e.g., NGINX, Envoy, AWS Load Balancer Controller) is running in the cluster to watch it and configure the proxy/ALB.
- **Traffic Flow:** External client -> Cloud LB -> Ingress Controller -> internal ClusterIP Service -> Pods.

**Example**
```text
Internet (HTTPS)
   │
   ▼
[ Cloud LB ] ──▶ [ Ingress Controller (TLS termination + L7 routing) ]
                      ├── /v1/partners ──▶ ClusterIP: partner-svc ──▶ Pods
                      └── /v1/reports  ──▶ ClusterIP: report-svc  ──▶ Pods
```

**Interview Angle**
- Why use one Ingress Controller in front of 20 microservices instead of 20 `LoadBalancer` Services? (Saves cloud LB costs, centralizes TLS certificates, rate limiting, and path/host routing in one place.)

**Common Pitfall**
- Applying an `Ingress` manifest and wondering why traffic doesn't route because no Ingress Controller is installed in the cluster.

### ConfigMaps & Secrets --- Must-Know

**Core Concept**
- **Decouple Config from Images:** Build one immutable Docker image and inject environment-specific settings (`DB_HOST`, log level, feature flags) per cluster/environment via **ConfigMaps** and sensitive values (`DB_PASSWORD`, API keys) via **Secrets**.
- **Two Injection Modes:**
  - **Environment Variables (`env` / `envFrom`):** Simple for Go `os.Getenv`, but requires a Pod restart to pick up updates.
  - **Volume Mounts:** Mounted as files inside the container; Kubernetes updates mounted files automatically (with ~1 min sync delay), though your app must reload them.
- **Secret Security Reality:** Kubernetes Secrets are **base64-encoded, not encrypted** by default! Enable `etcd` encryption at rest, restrict access with RBAC, or use External Secrets Operator / AWS Secrets Manager.

**Example**
```yaml
env:
  - name: LOG_LEVEL
    valueFrom:
      configMapKeyRef: { name: api-config, key: log_level }
  - name: DB_PASSWORD
    valueFrom:
      secretKeyRef: { name: api-secrets, key: db_password }
```

**Interview Angle**
- If you update a `ConfigMap`, do running Pods using `envFrom` automatically see the new value? (No—env vars are fixed at process start; you must trigger a rollout restart or use a tool like Reloader, whereas volume-mounted ConfigMaps update on disk eventually.)

**Common Pitfall**
- Treating Kubernetes `Secret` YAML as encrypted and committing it directly to Git—base64 is trivial encoding (`echo ... | base64 -d`).

### Health Probes (Liveness, Readiness, Startup) & Graceful Shutdown --- Must-Know

**Core Concept**
- **Three Probes:**
  - **startupProbe:** Runs first; disables liveness/readiness until slow-starting apps finish booting.
  - **readinessProbe (`/readyz`):** Controls traffic routing—if it fails, Pod stays alive but is removed from Service Endpoints (no new requests).
  - **livenessProbe (`/livez`):** Controls container restarts—if it fails repeatedly, `kubelet` kills and restarts the container.
- **Zero-Downtime Shutdown Race:** When terminating a Pod, Kubernetes sends `SIGTERM` to the container *and* removes the Pod IP from Endpoints **in parallel**. If your Go server exits immediately on `SIGTERM`, in-flight requests from kube-proxy/ALB fail with `502`!
- **Fix:** Fail `/readyz` on `SIGTERM` (or add a `preStop` sleep of ~5s), then call `srv.Shutdown(ctx)` in Go within `terminationGracePeriodSeconds` (default 30s) before `SIGKILL`.

**Example**
```text
Pod Termination Timeline:
t=0s: Pod marked Terminating
      ├─▶ Parallel: Endpoints controller removes Pod IP (takes 1-3s to propagate)
      └─▶ Parallel: preStop hook (`sleep 5`) OR app marks /readyz=503 -> waits 5s
t=5s: Go app receives SIGTERM -> stops accepting new conns -> srv.Shutdown(15s)
t=20s: All in-flight requests finish -> clean exit 0 (before SIGKILL at t=30s)
```

**Interview Angle**
- Why should `/livez` NOT check whether PostgreSQL or Redis is reachable? (If Redis blips for 10s, failing `/livez` restarts every healthy API Pod simultaneously, turning a minor dependency blip into a full cold-start outage—check dependencies in `/readyz` if needed, not `/livez`.)

**Common Pitfall**
- Using the exact same `/health` endpoint for both `livenessProbe` and `readinessProbe`, or forgetting `preStop` / graceful drain during rolling deploys.

### Resource Requests, Limits & QoS Classes --- Must-Know

**Core Concept**
- **Requests vs. Limits:**
  - **Requests:** Guaranteed minimum resources used by `kube-scheduler` to pick a Node with enough capacity.
  - **Limits:** Hard ceiling enforced by Linux cgroups.
- **CPU vs. Memory Behavior (Critical Difference):**
  - Exceeding **CPU limit** -> Linux CFS **throttles** the container (causes tail-latency spikes, does *not* kill the Pod).
  - Exceeding **Memory limit** -> Kernel **OOMKills** the container (`Exit Code 137`).
- **QoS Classes:** **Guaranteed** (`requests == limits` for CPU & memory—last to be evicted), **Burstable** (`requests < limits`), **BestEffort** (no requests/limits—evicted first under node pressure).

**Example**
```yaml
resources:
  requests:
    cpu: "250m"     # 0.25 vCPU guaranteed for scheduling
    memory: "256Mi"
  limits:
    memory: "256Mi" # Match request to avoid unexpected OOMKill; omit CPU limit or size generously
```

**Interview Angle**
- For a latency-sensitive Go service, why do many teams set `memory request == limit` and set `GOMEMLIMIT` (~80–90% of container memory limit), while leaving CPU limits high or unset? (Matches Go GC soft ceiling to prevent OOMKill `137`, while avoiding artificial CPU CFS throttling during brief GC/traffic bursts.)

**Common Pitfall**
- Setting a tiny CPU limit like `100m` on a multi-threaded Go service, causing periodic 100ms CFS quota stalls and mysterious $p_{99}$ latency spikes.

### Autoscaling: HPA, VPA & Cluster Autoscaler --- Must-Know

**Core Concept**
- **HPA (Horizontal Pod Autoscaler):** Scales the **number of Pod replicas** (`minReplicas` to `maxReplicas`) based on observed CPU/memory utilization (via Metrics Server) or custom metrics (RPS, Kafka consumer lag via KEDA).
- **VPA (Vertical Pod Autoscaler):** Adjusts CPU/memory **requests/limits** of Pods over time (usually requires Pod recreation; don't run VPA in auto mode on CPU/memory alongside HPA on CPU/memory).
- **Cluster Autoscaler / Karpenter:** Adds new Worker Nodes when Pods are stuck in `Pending` due to insufficient cluster CPU/memory, and removes underutilized Nodes.

**Example**
```text
Traffic Spike
   │
   ▼
[ HPA ] scales Deployment 3 -> 8 Pods
   │
   ▼ (if Nodes are full, Pods 6-8 stay Pending)
[ Cluster Autoscaler ] provisions 1 new EC2 Node -> Pods 6-8 schedule & become Ready
```

**Interview Angle**
- Why is CPU-based HPA often too slow or misleading for I/O-bound Go APIs or Kafka consumers? (An API waiting on slow DB queries or a Kafka consumer with growing lag may sit at 20% CPU; scaling on **request latency/RPS** or **Kafka consumer lag** via KEDA reacts accurately.)

**Common Pitfall**
- Configuring HPA without setting `resources.requests.cpu` on the container—HPA cannot compute utilization percentage without a `request` baseline and fails to scale.

### Namespaces, Labels, Selectors & RBAC --- Must-Know

**Core Concept**
- **Namespaces:** Virtual clusters inside one physical cluster (`dev`, `staging`, `prod`, `monitoring`) for naming scope, resource quotas, and RBAC boundaries. (Note: Namespaces do *not* block network traffic by default—use `NetworkPolicy` for network isolation.)
- **Labels & Selectors:** Key-value pairs (`app: partner-api`, `env: prod`) attached to objects; Deployments, Services, and NetworkPolicies dynamically bind to Pods via label selectors.
- **RBAC (Role-Based Access Control):** Controls *who* (User/ServiceAccount) can perform *what* verbs (`get`, `list`, `create`) on *which* resources (`pods`, `secrets`) via `Role`/`RoleBinding` (namespace-scoped) or `ClusterRole`/`ClusterRoleBinding` (cluster-wide).

**Example**
```text
[ ServiceAccount: partner-api-sa ]
         │ bound by RoleBinding
         ▼
[ Role: read-config ] ──▶ allows: get, list on ConfigMaps (in `prod` namespace only)
```

**Interview Angle**
- How do you give a Go Pod permission to call AWS S3 or Secrets Manager without storing static AWS keys in Kubernetes Secrets? (Associate a Kubernetes `ServiceAccount` with an IAM Role via **IRSA** on EKS, so the Pod receives short-lived temporary AWS credentials automatically.)

**Common Pitfall**
- Granting Pods the `default` ServiceAccount with overly broad `cluster-admin` permissions instead of least-privilege per-service Roles.

### Troubleshooting Kubernetes in Production (`kubectl` Debugging) --- Must-Know

**Core Concept**
- **Top Failure States & Meanings:**
  - `Pending`: Scheduler cannot place Pod (insufficient CPU/RAM on nodes, node selector/taint mismatch, or unbound PVC).
  - `ImagePullBackOff`: Wrong image tag, private registry auth secret missing, or network/DNS issue.
  - `CrashLoopBackOff`: Container starts and exits repeatedly (app panic, missing env var/secret, failed DB connection at boot, or failing `livenessProbe`).
  - `OOMKilled (Exit 137)`: Container exceeded its memory `limit`.
- **4-Step Triage Commands:** `kubectl get pods` -> `kubectl describe pod <name>` (check `Events` at bottom!) -> `kubectl logs <name> --previous` (logs from crashed container) -> `kubectl top pods` / `kubectl exec -it`.

**Example**
```bash
kubectl get pods -n prod
kubectl describe pod partner-api-7d9f8-x2k9p -n prod   # Check Events & Exit Code
kubectl logs partner-api-7d9f8-x2k9p -n prod --previous # Inspect crash before restart
kubectl get events -n prod --sort-by='.lastTimestamp'
```

**Interview Angle**
- A Pod is running (`1/1 Running`), yet callers get `503 Service Unavailable` from the Service. What do you check? (`kubectl get endpoints <svc>`—if empty, either the Service `selector` labels don't match the Pod's `labels`, `targetPort` doesn't match `containerPort`, or the Pod's `readinessProbe` is failing.)

**Common Pitfall**
- Running `kubectl logs <pod>` without `--previous` during a `CrashLoopBackOff`, which shows empty logs from the freshly restarting container instead of the crash stack trace.

---

## Good-to-Know

### StatefulSets, Volumes & PersistentVolumes (PV/PVC) --- Good-to-Know

**Core Concept**
- **Stateless vs. Stateful:** Deployments treat Pods as interchangeable cattle; **StatefulSets** give each Pod a **stable, ordered identity** (`kafka-0`, `kafka-1`, `kafka-2`), stable DNS via a Headless Service, and its own dedicated persistent storage that sticks to that ordinal across restarts.
- **PV, PVC & StorageClass:**
  - **StorageClass:** Template for dynamically provisioning cloud disks (e.g., AWS EBS `gp3`).
  - **PVC (PersistentVolumeClaim):** A Pod's *request* for storage (e.g., `50Gi ReadWriteOnce`).
  - **PV (PersistentVolume):** The actual provisioned storage resource bound to the PVC.

**Example**
```text
[ StatefulSet: kafka ]
   ├── kafka-0 ◀──▶ PVC-kafka-0 ◀──▶ EBS Volume A
   └── kafka-1 ◀──▶ PVC-kafka-1 ◀──▶ EBS Volume B
(If kafka-0 restarts on another node, PVC-kafka-0 reattaches Volume A)
```

**Interview Angle**
- Why do most teams run stateless Go APIs in Kubernetes Deployments while preferring managed RDS/Aurora for relational databases instead of StatefulSets? (Managed RDS handles automated backups, Multi-AZ failover, patching, and storage scaling without the operational risk of managing DB storage/quorum in-cluster.)

**Common Pitfall**
- Using `emptyDir` volume for data that must survive Pod crashes—`emptyDir` is wiped whenever the Pod is deleted or rescheduled.

### Jobs, CronJobs & Init Containers --- Good-to-Know

**Core Concept**
- **Init Containers:** Run sequentially to completion *before* the main app container starts (e.g., waiting for a dependency or running a lightweight preflight check); if an init container fails, the Pod restarts.
- **Job:** Runs one or more Pods to completion (`Exit 0`) for finite tasks (e.g., DB schema migrations, one-off data backfills), with configurable `backoffLimit` retries.
- **CronJob:** Runs a `Job` on a cron schedule (e.g., nightly reconciliation or `api_outbox` cleanup); configure `concurrencyPolicy: Forbid` if overlapping runs would corrupt state.

**Example**
```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: outbox-cleanup
spec:
  schedule: "0 2 * * *"
  concurrencyPolicy: Forbid # prevent overlapping runs if previous job is still running
```

**Interview Angle**
- Why is running DB schema migrations as a CI/CD pre-deploy **Job** (or Helm hook) better than running migrations inside every API Pod's `main()` at startup? (Avoids 10 API Pods racing to run `ALTER TABLE` concurrently during a deployment and decouples migration failure from Pod crash loops.)

**Common Pitfall**
- Leaving `concurrencyPolicy: Allow` (default) on a batch `CronJob`, causing two instances to process the same rows simultaneously if one run takes longer than the schedule interval.
