(() => {
  const $ = (s) => document.querySelector(s);
  const cfg = window.RUBYRIDE_CONFIG || {};
  const ICON = {"home": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 11l9-8 9 8\"/><path d=\"M5 10v10h14V10\"/><path d=\"M10 20v-6h4v6\"/></svg>", "bike": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"5.5\" cy=\"17.5\" r=\"3.5\"/><circle cx=\"18.5\" cy=\"17.5\" r=\"3.5\"/><circle cx=\"15\" cy=\"5\" r=\"1\"/><path d=\"M12 17.5V14l-3-3 4-3 2 3h2\"/></svg>", "file": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\"/><path d=\"M14 3v5h5\"/><path d=\"M9 13h6M9 17h6\"/></svg>", "calendar": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M16 3v4M8 3v4M3 10h18\"/><path d=\"M9 15l2 2 4-4\"/></svg>", "tag": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.2\"/></svg>", "chart": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/></svg>", "user": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0 1 16 0\"/></svg>", "menu": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 6h16M4 12h16M4 18h16\"/></svg>", "back": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M19 12H5M12 19l-7-7 7-7\"/></svg>", "search": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3\"/></svg>", "edit": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z\"/></svg>", "trash": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 6h18\"/><path d=\"M8 6V4h8v2\"/><path d=\"M6 6l1 14h10l1-14\"/><path d=\"M10 11v6M14 11v6\"/></svg>", "power": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 2v10\"/><path d=\"M18.4 6.6a9 9 0 1 1-12.8 0\"/></svg>", "swap": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M7 7h13l-3-3M17 17H4l3 3\"/></svg>", "save": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 3h11l4 4v14H5z\"/><path d=\"M8 3v5h7V3\"/><path d=\"M8 21v-7h8v7\"/></svg>"};
  const VEHICLE_MODELS = ["Evo Grand Lite 50cc", "Evo Max (70cc-đổi trụ)", "Evo Max Lite (50-đổi trụ)"];
  const VEHICLE_MODEL_ALIASES = new Map([
    ["evo grand lite - 50cc", VEHICLE_MODELS[0]],
    ["vinfast evo grant lite - 50cc", VEHICLE_MODELS[0]]
  ]);
  const canonicalVehicleModel = value => {
    const model = String(value || "").trim();
    return VEHICLE_MODELS.find(item => item.toLocaleLowerCase("vi") === model.toLocaleLowerCase("vi"))
      || VEHICLE_MODEL_ALIASES.get(model.toLocaleLowerCase("vi")) || "";
  };
  const statusLabels = {
    available: "Đang rảnh", rented: "Đang cho thuê",
    maintenance: "Bảo trì", inactive: "Ngừng hoạt động"
  };
  let db = null, currentUser = null, vehicles = [], vehicleFilter = "all", editingVehicleId = null, customerSearchSeq = 0, customerSearchTimer = null;
  let selectedContractVehicles = new Map(), customerCache = [], customerMode = "none", activeContractId = null;
  let contractVehicleOptionsOpen = false;
  let toastTimer;

  const moneySafeText = (value) => String(value ?? "").replace(/[&<>"']/g, c =>
    ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  function toast(message, type) {
    if (!type) type = /^(Không|Chưa|Lỗi|Có lỗi|Hãy|Vui lòng|Xe .* (đang|chưa))/i.test(String(message)) ? "error" : "success";
    const el = $("#toast");
    el.className = "toast show " + type;
    el.innerHTML = `<span class="toast-ico">${type === "success" ? "✓" : "!"}</span><span>${moneySafeText(message)}</span>`;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), type === "success" ? 3400 : 6500);
  }
  function setLoginMessage(message, isError = true) {
    const el = $("#loginMessage"); el.textContent = message;
    el.style.color = isError ? "#c52b5d" : "#288354";
  }
  function showAuth() { $("#authScreen").classList.remove("hidden"); $("#app").classList.add("hidden"); }
  function showApp() { $("#authScreen").classList.add("hidden"); $("#app").classList.remove("hidden"); }
  function openDrawer() { document.body.classList.add("drawer-open"); }
  function closeDrawer() { document.body.classList.remove("drawer-open"); }

  let currentScreen = "home", navDepth = 0;
  function go(screen, filter = null, fromPop = false) {
    if (!fromPop && screen !== currentScreen) { navDepth++; try { history.pushState({ screen, depth: navDepth }, ""); } catch (_) {} }
    currentScreen = screen;
    updateBackButton();
    if (screen === "contract-detail") { try { window.scrollTo(0, 0); } catch (_) {} }
    document.querySelectorAll(".screen").forEach(el => el.classList.toggle("active", el.id === `screen-${screen}`));
    document.querySelectorAll(".drawer-link[data-go]").forEach(el => {
      el.classList.toggle("active", el.dataset.go === screen);
    });
    closeDrawer();
    if (screen === "vehicles") {
      if (filter) setVehicleFilter(filter);
      loadVehicles();
    }
    if (screen === "home") loadDashboard();
    if (screen === "contracts") loadActiveRentals("#contractList");
    if (screen === "calendar") loadActiveRentals("#calendarList");
    if (screen === "prices") loadPriceRules();
    if (screen === "expenses") loadExpenses();
    if (screen === "stats") loadStats();
    if (screen === "more" && currentUser) $("#signedInEmail").textContent = currentUser.email || "Tài khoản RubyRide";
  }

  async function connectAndRestore() {
    if (!window.supabase || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      showAuth();
      setLoginMessage("Chưa cấu hình Supabase publishable/anon key trong config.js.");
      return;
    }
    db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    const { data, error } = await db.auth.getSession();
    if (error) { showAuth(); setLoginMessage(error.message); return; }
    if (data.session) await onSignedIn(data.session.user);
    else showAuth();
    db.auth.onAuthStateChange((_event, session) => {
      if (session?.user) onSignedIn(session.user);
      else { currentUser = null; vehicles = []; showAuth(); }
    });
  }

  async function onSignedIn(user) {
    currentUser = user;
    showApp();
    $("#signedInEmail").textContent = user.email || "Tài khoản RubyRide";
    await loadDashboard();
  }

  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db) return setLoginMessage("Chưa kết nối Supabase. Hãy kiểm tra config.js.");
    const button = $("#loginButton"); button.disabled = true; button.textContent = "Đang đăng nhập...";
    setLoginMessage("");
    const { error } = await db.auth.signInWithPassword({
      email: $("#loginEmail").value.trim(),
      password: $("#loginPassword").value
    });
    button.disabled = false; button.textContent = "Đăng nhập";
    if (error) setLoginMessage("Đăng nhập chưa thành công: " + dbErrorText(error));
  });

  async function loadVehicles() {
    if (!db || !currentUser) return;
    $("#vehicleList").innerHTML = '<div class="loading-panel">Đang tải danh sách xe...</div>';
    const { data, error } = await db.from("vehicles")
      .select("id,vehicle_code,model,license_plate,color,trunk_code,chassis_number,vehicle_type,status,battery_percent,notes,created_at")
      .order("created_at", { ascending: false });
    if (error) {
      vehicles = [];
      $("#vehicleList").innerHTML = `<div class="error-panel">Không tải được danh sách xe: ${moneySafeText(dbErrorText(error))}</div>`;
      updateDashboardCounts();
      return error;
    }
    vehicles = (data || []).sort((a, b) =>
      String(a.vehicle_code || "").localeCompare(String(b.vehicle_code || ""), "vi", { numeric: true, sensitivity: "base" })
    );
    const types = [...new Set(vehicles.map(v => (v.vehicle_type || "").trim()).filter(Boolean))];
    if (!types.includes("Xe máy điện")) types.unshift("Xe máy điện");
    $("#vehicleTypeList").innerHTML = types.map(t => `<option value="${moneySafeText(t)}">`).join("");
    renderVehicles();
    updateDashboardCounts();
    return null;
  }

  const VEHICLE_STATUS_LABEL = { all: "Tất cả", available: "Đang rảnh", rented: "Đang thuê", maintenance: "Bảo trì", inactive: "Ngừng hoạt động" };
  function setVehicleFilter(filter) {
    vehicleFilter = filter;
    const sel = $("#vehicleStatusSelect"); if (sel) sel.value = filter;
    renderVehicles();
  }

  function renderVehicles() {
    const rawQuery = ($("#vehicleSearch")?.value || "").trim();
    $("#vehicleSearchClear").classList.toggle("hidden", !rawQuery);
    const tokens = fold(rawQuery).split(/\s+/).filter(Boolean);
    const filtered = vehicles.filter(v => {
      if (vehicleFilter !== "all" && v.status !== vehicleFilter) return false;
      if (!tokens.length) return true;
      const hay = fold([v.vehicle_code, v.model, v.license_plate, v.color, v.trunk_code, v.chassis_number, v.vehicle_type, v.notes].filter(Boolean).join(" "));
      return tokens.every(t => hay.includes(t));
    });
    $("#vehicleSummary").innerHTML = `<b>${VEHICLE_STATUS_LABEL[vehicleFilter] || "Tất cả"}</b> (${filtered.length})${rawQuery ? ` · tìm “${moneySafeText(rawQuery)}”` : ""}`;
    if (!filtered.length) {
      $("#vehicleList").innerHTML = `<div class="empty-panel"><div class="empty-icon">🛵</div><b>${vehicles.length ? "Không tìm thấy xe phù hợp" : "Chưa có xe nào"}</b><p>${vehicles.length ? "Thử thay đổi từ khóa hoặc trạng thái." : "Chọn “Thêm xe” để nhập chiếc xe đầu tiên vào RubyRide."}</p></div>`;
      return;
    }
    $("#vehicleList").innerHTML = filtered.map(v => {
      const details = [
        v.model,
        v.license_plate ? `Biển số: ${v.license_plate}` : null,
        v.color,
        v.trunk_code ? `Mã số cốp xe: ${v.trunk_code}` : null,
        v.chassis_number ? `Số khung: ${v.chassis_number}` : null
      ].filter(Boolean).map(moneySafeText).join(" · ") || "Chưa bổ sung thông tin";
      const battery = v.battery_percent == null ? "Chưa cập nhật pin" : `Pin ${v.battery_percent}%`;
      return `<article class="vehicle-card">
        <div class="vehicle-card-top"><div><div class="vehicle-code">${moneySafeText(v.vehicle_code)}</div><div class="vehicle-meta">${details}</div></div>
        <span class="status-pill status-${v.status}">${statusLabels[v.status] || "Chưa xác định"}</span></div>
        <div class="vehicle-card-bottom"><span class="battery-label">🔋 ${battery}</span><span class="card-actions"><button class="icon-act" data-edit-vehicle="${v.id}" title="Chỉnh sửa" aria-label="Chỉnh sửa xe">${ICON.edit}</button><button class="icon-act danger" data-delete-vehicle="${v.id}" title="Xóa xe" aria-label="Xóa xe">${ICON.trash}</button></span></div>
      </article>`;
    }).join("");
  }

  function updateDashboardCounts() {
    $("#homeRented").textContent = vehicles.filter(v => v.status === "rented").length;
    $("#homeAvailable").textContent = vehicles.filter(v => v.status === "available").length;
  }
  function formatDateTime(value) {
    if (!value) return "Chưa có thời hạn trả";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Thời hạn chưa hợp lệ";
    return formatDateTimeParts(date);
  }
  function formatDateTimeParts(date) {
    const p = value => String(value).padStart(2, "0");
    return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()} ${p(date.getHours())}:${p(date.getMinutes())}`;
  }

  function dueState(value) {
    if (!value) return { label:"Chưa đặt hạn trả", cls:"due-unknown" };
    const hours = (new Date(value).getTime() - Date.now()) / 3600000;
    if (hours < 0) return { label:"Đã quá hạn", cls:"due-late" };
    if (hours <= 24) return { label:"Sắp đến hạn", cls:"due-soon" };
    return { label:"Đang trong hạn", cls:"due-normal" };
  }

  async function loadActiveRentals(target = "#homeActiveRentals") {
    if (!db || !currentUser) return;
    const host = $(target);
    if (!host) return;
    host.innerHTML = '<div class="loading-panel">Đang tải hợp đồng đang hoạt động...</div>';
    let rentalQuery = db.from("contract_vehicles")
      .select("id,contract_id,rental_start_at,planned_return_at,actual_return_at,daily_rate,billable_days,line_total,status,notes,updated_at,contracts!inner(id,contract_code,status,notes,signed_at,created_at,updated_at,discount_amount,customer:customers(full_name,phone,document_number,nationality,address)),vehicle:vehicles(vehicle_code,model,license_plate)")
      .order("planned_return_at", { ascending:true, nullsFirst:false });
    if (target !== "#contractList") rentalQuery = rentalQuery.eq("status", "active").eq("contracts.status", "active");
    const { data, error } = await rentalQuery;
    if (error) {
      host.innerHTML = `<div class="error-panel">Chưa tải được hợp đồng: ${moneySafeText(error.message)}<br><small>Kiểm tra quan hệ bảng và quyền đọc dữ liệu trong Supabase.</small></div>`;
      return;
    }
    const groups = new Map();
    for (const item of (data || [])) {
      const contract = item.contracts || {};
      if (!groups.has(item.contract_id)) groups.set(item.contract_id, { id:item.contract_id, contract, vehicles:[] });
      groups.get(item.contract_id).vehicles.push(item);
    }
    const rentalGroups = [...groups.values()];
    if (rentalGroups.length) {
      const contractIds = rentalGroups.map(group => group.id);
      const vehicleIds = rentalGroups.flatMap(group => group.vehicles.map(vehicle => vehicle.id));
      const [paymentRes, extensionRes] = await Promise.all([
        db.from("payments").select("contract_id,direction,amount,payment_type").in("contract_id", contractIds),
        vehicleIds.length ? db.from("extensions").select("contract_vehicle_id,additional_amount").in("contract_vehicle_id", vehicleIds) : Promise.resolve({ data: [] })
      ]);
      if (!paymentRes.error) {
        const paymentsByContract = new Map();
        (paymentRes.data || []).forEach(payment => paymentsByContract.set(payment.contract_id, [...(paymentsByContract.get(payment.contract_id) || []), payment]));
        const extensionsByVehicle = new Map();
        (extensionRes.data || []).forEach(extension => extensionsByVehicle.set(extension.contract_vehicle_id, (extensionsByVehicle.get(extension.contract_vehicle_id) || 0) + Number(extension.additional_amount || 0)));
        rentalGroups.forEach(group => {
          const contractPayments = paymentsByContract.get(group.id) || [];
          const rentalSubtotal = group.vehicles.reduce((sum, vehicle) => sum + Number(vehicle.line_total || 0), 0);
          const extensionTotal = group.vehicles.reduce((sum, vehicle) => sum + (vehicle.status === "returned" ? 0 : (extensionsByVehicle.get(vehicle.id) || 0)), 0);
          const discount = Number(group.contract.discount_amount || 0);
          const customerRefund = contractPayments.filter(payment => payment.direction === "out" && payment.payment_type === "refund").reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
          const contractTotal = Math.max(0, rentalSubtotal - discount) + extensionTotal - customerRefund;
          const received = contractPayments.filter(payment => payment.direction === "in").reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
          const depositRefunded = contractPayments.filter(payment => payment.direction === "out" && payment.payment_type === "deposit").reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
          group.payment = { contractTotal: Math.max(0, contractTotal), balance: Math.max(0, contractTotal - (received - depositRefunded)) };
        });
      }
    }
    if (target === "#calendarList") { calendarGroupsCache = [...groups.values()]; renderCalendarList(); return; }
    if (target === "#contractList") { contractGroupsCache = [...groups.values()]; renderContractList(); return; }
    homeGroupsCache = [...groups.values()]; renderHomeList();
  }

  async function loadDashboard() {
    if (!db || !currentUser) return;
    await loadVehicles();
    updateDashboardCounts();
    await loadActiveRentals("#homeActiveRentals");
  }

  function localDateTimeValue(date) {
    const pad = n => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function clearCustomerSearch(clearInput = false) {
    clearTimeout(customerSearchTimer);
    customerSearchTimer = null;
    customerSearchSeq++;
    customerCache = [];
    const host = $("#customerSearchResults");
    host.innerHTML = "";
    host.classList.add("hidden");
    if (clearInput) $("#customerSearch").value = "";
    return customerSearchSeq;
  }

  function syncCustomerEntryUi() {
    const isNew = customerMode === "new";
    $("#customerSearchPanel").classList.toggle("hidden", isNew);
    $("#customerFields").classList.toggle("hidden", customerMode === "none");
    const button = $("#toggleNewCustomer");
    button.classList.toggle("is-active", isNew);
    button.setAttribute("aria-expanded", String(isNew));
    $("#toggleNewCustomerIcon").textContent = isNew ? "←" : "＋";
    $("#toggleNewCustomerText").textContent = isNew ? "Quay lại tìm khách hàng cũ" : "Thêm khách hàng mới";
    $("#toggleNewCustomerHint").textContent = isNew ? "Chọn hồ sơ khách đã có trong danh sách" : "Không tìm thấy khách? Tạo hồ sơ mới";
  }

  async function openContractDialog() {
    const form = $("#contractForm"); form.reset();
    $("#contractFormMessage").textContent = "";
    customerMode = "none";
    clearCustomerSearch(true);
    $("#customerId").value = "";
    syncCustomerEntryUi();
    selectedContractVehicles = new Map(); contractVehicleOptionsOpen = false; resetDocuments();
    const nowLocal = localDateTimeValue(new Date());
    $("#rentalStartAt").value = nowLocal; $("#rentalStartAt").max = nowLocal;
    $("#plannedReturnAt").value = localDateTimeValue(new Date(Date.now() + 24 * 3600000));
    $("#rentalStartAtDisplay").value = formatContractDateTime(nowLocal);
    $("#plannedReturnAtDisplay").value = formatContractDateTime($("#plannedReturnAt").value);
    $("#totalDays").value = "1"; lastDateEdit = "days";
    resetContractPhotos(); $("#contractEstimate").classList.add("hidden"); $("#rentalDaysHint").textContent = "";
    const saveButton = $("#saveContract");
    saveButton.disabled = true;
    saveButton.textContent = "Đang tải xe...";
    $("#contractDialog").showModal();
    renderContractVehiclePicker(true);
    customerCache = [];
    contractPriceRules = [];
    const priceRequest = Promise.resolve(db.from("price_rules").select("*").eq("is_active", true));
    let vehicleError;
    try {
      vehicleError = await loadVehicles();
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Tạo hợp đồng";
    }
    if (vehicleError) {
      selectedContractVehicles.clear();
      $("#contractVehiclePicker").innerHTML = `<div class="error-panel">Không tải được danh sách xe: ${moneySafeText(dbErrorText(vehicleError))}</div>`;
    } else {
      renderContractVehiclePicker();
    }
    const priceRes = await priceRequest;
    contractPriceRules = priceRes.error ? [] : (priceRes.data || []);
    if (priceRes.error) {
      $("#contractFormMessage").textContent = `Không tải được bảng giá: ${dbErrorText(priceRes.error)}. Hãy nhập giá/ngày thủ công cho từng xe.`;
    }
    refreshVehicleHints();
  }

  async function renderCustomerSearchResults(query, requestId) {
    const host = $("#customerSearchResults");
    const q = query.trim();
    const safe = q.replace(/[%,()_\\]/g, " ").trim();
    if (requestId !== customerSearchSeq || customerMode === "new") return;
    if (safe.length < 2) { host.classList.add("hidden"); host.innerHTML = ""; customerCache=[]; return; }
    host.innerHTML = '<div class="customer-no-result">Đang tìm khách hàng...</div>'; host.classList.remove("hidden");
    const fields = "id,full_name,phone,document_type,document_number,nationality,address";
    const [byName,byPhone] = await Promise.all([
      db.from("customers").select(fields).ilike("full_name",`%${safe}%`).order("full_name").limit(8),
      db.from("customers").select(fields).ilike("phone",`%${safe}%`).limit(8)
    ]);
    if (requestId !== customerSearchSeq || customerMode === "new") return;
    if (byName.error || byPhone.error) {
      host.innerHTML = `<div class="customer-no-result">Không tìm được khách hàng: ${moneySafeText((byName.error||byPhone.error).message)}</div>`; return;
    }
    customerCache = [...new Map([...(byName.data||[]),...(byPhone.data||[])].map(c=>[c.id,c])).values()].slice(0,12);
    host.innerHTML = customerCache.length ? customerCache.map(c => `<button type="button" class="customer-result" data-customer-id="${c.id}"><b>${moneySafeText(c.full_name)}</b><small>${moneySafeText(c.phone || "Chưa có SĐT")}</small></button>`).join("") : '<div class="customer-no-result">Không tìm thấy khách phù hợp. Bạn có thể thêm khách mới.</div>';
    host.classList.remove("hidden");
  }

  function fillCustomerFields(customer, mode = "existing") {
    const form = $("#contractForm");
    clearCustomerSearch();
    customerMode = mode;
    $("#customerId").value = customer?.id || "";
    form.elements.new_customer_name.value = customer?.full_name || "";
    form.elements.new_customer_phone.value = customer?.phone || "";
    form.elements.new_customer_doc_type.value = customer?.document_type || "";
    form.elements.new_customer_doc_number.value = customer?.document_number || "";
    form.elements.new_customer_nationality.value = customer?.nationality || "";
    form.elements.new_customer_address.value = customer?.address || "";
    $("#customerSearch").value = mode === "existing" && customer ? `${customer.full_name}${customer.phone ? " · " + customer.phone : ""}` : "";
    syncCustomerEntryUi();
  }

  function renderContractVehiclePicker(isLoading = false) {
    const available = vehicles.filter(v => v.status === "available");
    const loadingWithoutCachedVehicles = isLoading && !available.length;
    const selectedCount = selectedContractVehicles.size;
    const toggleText = selectedCount ? `Đã chọn ${selectedCount} xe`
      : loadingWithoutCachedVehicles ? "Đang tải danh sách xe..." : "Chọn xe đang rảnh";
    $("#contractVehiclePicker").innerHTML = `
      <div class="vehicle-dropdown${contractVehicleOptionsOpen ? " is-open" : ""}">
        <button type="button" class="vehicle-dropdown-toggle" id="toggleContractVehicles" aria-expanded="${contractVehicleOptionsOpen}" aria-controls="availableContractVehicleOptions">
          <span class="vehicle-dropdown-label">${moneySafeText(toggleText)}</span><span class="vehicle-dropdown-chevron" aria-hidden="true">⌄</span>
        </button>
        <div id="availableContractVehicleOptions" class="contract-vehicle-options${contractVehicleOptionsOpen ? "" : " hidden"}" role="group" aria-label="Xe đang rảnh">
          ${available.map(v => `
            <label class="contract-vehicle-option${selectedContractVehicles.has(v.id) ? " is-selected" : ""}">
              <input type="checkbox" data-contract-vehicle="${moneySafeText(v.id)}" ${selectedContractVehicles.has(v.id) ? "checked" : ""}>
              <span><b>${moneySafeText(v.vehicle_code)}</b><small>${moneySafeText([v.model, v.license_plate ? `Biển số ${v.license_plate}` : ""].filter(Boolean).join(" · ") || "Xe máy điện")}</small></span>
            </label>`).join("")}
          ${loadingWithoutCachedVehicles ? '<div class="loading-panel">Đang tải danh sách xe...</div>' : ""}
          ${!isLoading && !available.length ? '<div class="empty-panel">Hiện không có xe đang rảnh.</div>' : ""}
        </div>
      </div>
      <div id="selectedContractVehicleList" class="selected-contract-vehicles"></div>
      ${available.length ? `<small class="field-help">${available.length} xe đang rảnh · Có thể chọn nhiều xe.</small>` : ""}`;
    renderSelectedContractVehicles();
  }

  function updateContractVehicleToggle() {
    const label = $("#toggleContractVehicles .vehicle-dropdown-label");
    if (label) label.textContent = selectedContractVehicles.size ? `Đã chọn ${selectedContractVehicles.size} xe` : "Chọn xe đang rảnh";
  }

  function renderSelectedContractVehicles() {
    const host = $("#selectedContractVehicleList");
    if (!host) return;
    if (!selectedContractVehicles.size) {
      host.innerHTML = '<div class="selected-empty">Chưa chọn xe nào.</div>';
      refreshVehicleHints();
      return;
    }
    host.innerHTML = [...selectedContractVehicles.values()].map(item => `
      <div class="selected-contract-vehicle">
        <div class="selected-vehicle-name"><b>${moneySafeText(item.vehicle.vehicle_code)}</b><small>${moneySafeText([item.vehicle.model,item.vehicle.license_plate].filter(Boolean).join(" · ") || "Xe máy điện")}</small></div>
        <label>Giá/ngày (₫)<input type="number" min="0" step="1000" placeholder="Theo bảng giá" data-selected-rate="${item.vehicle.id}" value="${item.rate ?? ""}"></label>
        <button type="button" class="remove-selected-vehicle" data-remove-vehicle="${item.vehicle.id}">Xóa</button>
        <small class="rate-hint" data-hint-for="${item.vehicle.id}"></small>
      </div>`).join("");
    refreshVehicleHints();
  }

  $("#contractVehiclePicker").addEventListener("change", event => {
    const checkbox = event.target.closest("[data-contract-vehicle]");
    if (!checkbox) return;
    const vehicle = vehicles.find(v => v.id === checkbox.dataset.contractVehicle && v.status === "available");
    if (checkbox.checked && !vehicle) {
      checkbox.checked = false;
      checkbox.closest(".contract-vehicle-option").classList.remove("is-selected");
      return;
    }
    if (checkbox.checked && vehicle) selectedContractVehicles.set(vehicle.id, { vehicle, rate: "" });
    else selectedContractVehicles.delete(checkbox.dataset.contractVehicle);
    checkbox.closest(".contract-vehicle-option").classList.toggle("is-selected", checkbox.checked && Boolean(vehicle));
    updateContractVehicleToggle();
    renderSelectedContractVehicles();
  });
  $("#contractVehiclePicker").addEventListener("input", event => {
    const id = event.target.dataset.selectedRate;
    if (id && selectedContractVehicles.has(id)) selectedContractVehicles.get(id).rate = event.target.value;
    if (id) refreshVehicleHints();
  });
  $("#contractVehiclePicker").addEventListener("click", event => {
    const toggle = event.target.closest("#toggleContractVehicles");
    if (toggle) {
      contractVehicleOptionsOpen = !contractVehicleOptionsOpen;
      toggle.setAttribute("aria-expanded", String(contractVehicleOptionsOpen));
      toggle.closest(".vehicle-dropdown").classList.toggle("is-open", contractVehicleOptionsOpen);
      $("#availableContractVehicleOptions").classList.toggle("hidden", !contractVehicleOptionsOpen);
      return;
    }
    const id = event.target.closest("[data-remove-vehicle]")?.dataset.removeVehicle;
    if (!id) return;
    selectedContractVehicles.delete(id);
    const checkbox = $("#contractVehiclePicker").querySelector(`[data-contract-vehicle="${id}"]`);
    if (checkbox) {
      checkbox.checked = false;
      checkbox.closest(".contract-vehicle-option").classList.remove("is-selected");
    }
    updateContractVehicleToggle();
    renderSelectedContractVehicles();
  });

  $("#addContract").addEventListener("click", openContractDialog);
  $("#closeContractDialog").addEventListener("click", () => $("#contractDialog").close());
  $("#cancelContract").addEventListener("click", () => $("#contractDialog").close());
  $("#customerSearch").addEventListener("input", event => {
    if (customerMode === "existing" && $("#customerId").value) {
      $("#customerId").value = ""; customerMode = "none"; syncCustomerEntryUi();
    }
    const requestId = clearCustomerSearch();
    const query=event.target.value;
    if (customerMode === "new") return;
    const safeQuery = query.trim().replace(/[%,()_\\]/g, " ").trim();
    if (safeQuery.length < 2) return;
    const host = $("#customerSearchResults");
    host.innerHTML = '<div class="customer-no-result">Đang tìm khách hàng...</div>';
    host.classList.remove("hidden");
    customerSearchTimer=setTimeout(()=>renderCustomerSearchResults(query, requestId),250);
  });
  $("#customerSearchResults").addEventListener("click", event => {
    const button = event.target.closest("[data-customer-id]");
    if (!button) return;
    const customer = customerCache.find(c => c.id === button.dataset.customerId);
    if (customer) fillCustomerFields(customer, "existing");
  });
  $("#toggleNewCustomer").addEventListener("click", () => {
    if (customerMode === "new") {
      customerMode = "none";
      clearCustomerSearch(true);
      $("#customerId").value = "";
      syncCustomerEntryUi();
      return;
    }
    fillCustomerFields(null, "new");
    $("#customerId").value = ""; $("#customerSearch").value = "";
    resetDocuments();
  });

  // ======================= OCR GIẤY TỜ (CCCD / PASSPORT) =======================
  const MAX_DOC_IMAGES = 2;
  let documentItems = [], documentSeq = 0, ocrChain = Promise.resolve();
  const autoFilled = { name:"", number:"", type:"", nationality:"", address:"" };

  // ---- pure-start (hàm thuần, không đụng DOM) ----
  // Bỏ dấu nhưng GIỮ NGUYÊN độ dài chuỗi để chỉ số khớp với chuỗi gốc.
  const foldChar = ch => {
    const b = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const r = (b === "đ" || b === "Đ") ? "D" : b.toUpperCase();
    return r.length === 1 ? r : ch;
  };
  const fold = s => Array.from(String(s || "")).map(foldChar).join("");
  const CONFUSE = { O:"0", Q:"0", D:"0", I:"1", L:"1", "|":"1", "!":"1", Z:"2", S:"5", B:"8", G:"6" };
  const provinceOk = v => { const p = Number(v.slice(0, 3)); return p >= 1 && p <= 96; };
  const NAME_LABEL_SRC = "H[O0][\\s,]*(?:CHU[\\s]*DEM[\\s]*)?(?:VA[\\s]*)?TEN|FULL[\\s]*NAME|SURNAME|GIVEN[\\s]*NAMES?";
  const NUMBER_LABEL = /\bSO\b|\bNO\b|NO\.|\bN0\b|IDENTITY|DINH DANH|PERSONAL|\bID\b/;
  const NOT_NAME = /CAN CUOC|CONG HOA|XA HOI|CHU NGHIA|DOC LAP|HANH PHUC|SOCIALIST|REPUBLIC|CITIZEN|IDENTITY|PASSPORT|HO CHIEU|NATIONALITY|QUOC TICH|DATE OF|PLACE OF|NGAY SINH|GIOI TINH|QUE QUAN|NOI THUONG|NOI CU TRU|NGAY CAP|GIA TRI|FULL NAME|HO VA TEN|HO, CHU DEM|EXPIRY|PERSONAL|IDENTIFICATION|\bCARD\b|\bSEX\b|ORIGIN|RESIDENCE|THUONG TRU|^VIET NAM$|^VIETNAM$/;
  const COUNTRY = { VNM:"Việt Nam", RUS:"Nga", USA:"Hoa Kỳ", GBR:"Anh", AUS:"Úc", CAN:"Canada", FRA:"Pháp", DEU:"Đức", JPN:"Nhật Bản", KOR:"Hàn Quốc", CHN:"Trung Quốc", TWN:"Đài Loan", HKG:"Hồng Kông", THA:"Thái Lan", SGP:"Singapore", MYS:"Malaysia", IDN:"Indonesia", PHL:"Philippines", KHM:"Campuchia", LAO:"Lào", MMR:"Myanmar", IND:"Ấn Độ", PAK:"Pakistan", BGD:"Bangladesh", LKA:"Sri Lanka", NPL:"Nepal", MNG:"Mông Cổ", KAZ:"Kazakhstan", UZB:"Uzbekistan", UKR:"Ukraine", BLR:"Belarus", POL:"Ba Lan", CZE:"Séc", SVK:"Slovakia", HUN:"Hungary", ROU:"Romania", BGR:"Bulgaria", SRB:"Serbia", HRV:"Croatia", LTU:"Litva", LVA:"Latvia", EST:"Estonia", FIN:"Phần Lan", SWE:"Thụy Điển", NOR:"Na Uy", DNK:"Đan Mạch", ISL:"Iceland", IRL:"Ireland", NLD:"Hà Lan", BEL:"Bỉ", LUX:"Luxembourg", CHE:"Thụy Sĩ", AUT:"Áo", ITA:"Ý", ESP:"Tây Ban Nha", PRT:"Bồ Đào Nha", GRC:"Hy Lạp", TUR:"Thổ Nhĩ Kỳ", ISR:"Israel", ARE:"UAE", SAU:"Ả Rập Xê Út", EGY:"Ai Cập", ZAF:"Nam Phi", NZL:"New Zealand", BRA:"Brazil", ARG:"Argentina", MEX:"Mexico", CHL:"Chile", COL:"Colombia", GEO:"Georgia", ARM:"Armenia", AZE:"Azerbaijan" };

  function cleanNameText(value) {
    const tokens = String(value).replace(/[^\p{L}\s'-]/gu, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    const lone = t => t.length === 1 && t === t.toLowerCase() && t !== t.toUpperCase();
    while (tokens.length && lone(tokens[0])) tokens.shift();
    while (tokens.length && lone(tokens[tokens.length - 1])) tokens.pop();
    return tokens.join(" ");
  }
  function upperRatio(text) {
    const letters = Array.from(text).filter(c => c !== c.toUpperCase() || c !== c.toLowerCase());
    if (!letters.length) return 0;
    return letters.filter(c => c === c.toLocaleUpperCase("vi")).length / letters.length;
  }
  function validNameLine(orig, foldedLine, needUpper) {
    const clean = cleanNameText(orig);
    const words = clean.split(" ").filter(Boolean);
    const letters = clean.replace(/[^\p{L}]/gu, "");
    if (words.length < 2 || words.length > 7 || letters.length < 3) return "";
    if (words.some(w => w.length > 14)) return "";
    if (/\d/.test(orig.replace(/[|!]/g, ""))) return "";
    if (NOT_NAME.test(foldedLine) || new RegExp(NAME_LABEL_SRC).test(foldedLine)) return "";
    if (needUpper && upperRatio(clean) < 0.8) return "";
    return clean.toLocaleUpperCase("vi");
  }
  const mrzToName = t => t.replace(/</g, " ").replace(/\s+/g, " ").trim();
  const SWAPS = { O:"0", "0":"O", I:"1", "1":"I", B:"8", "8":"B", S:"5", "5":"S", Z:"2", "2":"Z", G:"6", "6":"G", Q:"0" };
  // Mã kiểm tra ICAO 9303 (trọng số 7-3-1).
  const icaoCheck = str => { let sum = 0; for (let i = 0; i < str.length; i++) { const c = str[i]; const v = c === "<" ? 0 : /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55; sum += v * [7, 3, 1][i % 3]; } return sum % 10; };
  // Phần đệm "<" hay bị OCR đọc thành K/S/C/X; bỏ các từ đuôi toàn ký tự đó.
  const junkToken = t => (t.match(/[KSCX]/g) || []).length >= t.length / 2;
  function mrzWords(text) {
    const w = mrzToName(text).split(" ").filter(Boolean);
    while (w.length > 1 && junkToken(w[w.length - 1])) w.pop();
    return w.join(" ");
  }

  // Trả về các ứng viên thô; việc chọn kết quả cuối nằm ở pickBest().
  function parseDocumentText(rawText) {
    const lines = String(rawText || "").split(/\r?\n/).map(l => l.normalize("NFC").replace(/\s+/g, " ").trim()).filter(Boolean);
    const folded = lines.map(fold);
    const all = folded.join("\n");
    const out = { names: [], numbers: [], type: "", nationality: "" };

    // --- MRZ (dòng có nhiều ký tự "<") ---
    const mrz = lines.map((l, i) => ({ i, t: folded[i].replace(/\s/g, "").replace(/[«‹›(\[{]/g, "<") }))
      .filter(x => x.t.length >= 24 && (x.t.match(/</g) || []).length >= 2 && /^[A-Z0-9<]+$/.test(x.t));
    let passportMrz = false, cccdMrzIndex = -1;
    for (const x of mrz) {
      let m = x.t.match(/^P[A-Z<]([A-Z]{3})([A-Z<]+)/); // bỏ qua đuôi rác (chữ số lạc) sau phần tên
      if (m) {
        passportMrz = true;
        let body = m[2]; const cut = body.indexOf("<<<"); if (cut >= 0) body = body.slice(0, cut);
        const parts = body.split("<<").filter(Boolean);
        const surname = mrzWords(parts[0] || ""), given = mrzWords(parts.slice(1).join(" "));
        const name = m[1] === "VNM" ? `${surname} ${given}`.trim() : `${given} ${surname}`.trim();
        if (name.split(" ").length >= 2) out.names.push({ value: name, score: 5 });
        out.nationality = COUNTRY[m[1]] || m[1];
        continue;
      }
      m = x.t.match(/^([A-Z0-9<]{9})([0-9<O])([A-Z]{3})/);
      if (m && /[0-9]/.test(m[1])) {
        passportMrz = true;
        let num = m[1], valid = false;
        const check = m[2] === "O" ? "0" : m[2];
        if (/\d/.test(check)) {
          valid = icaoCheck(num) === Number(check);
          if (!valid) {
            // Thử sửa đúng 1 ký tự hay bị nhầm. Nếu trường chủ yếu là số thì chỉ đổi chữ->số;
            // chỉ nhận khi có DUY NHẤT một cách sửa khớp mã kiểm tra (tránh trùng ngẫu nhiên).
            const mostlyDigits = (num.match(/\d/g) || []).length >= num.length - 2;
            const fixes = [];
            for (let k = 0; k < num.length; k++) {
              const alt = SWAPS[num[k]]; if (!alt) continue;
              if (mostlyDigits && /\d/.test(num[k])) continue;
              const cand = num.slice(0, k) + alt + num.slice(k + 1);
              if (icaoCheck(cand) === Number(check)) fixes.push(cand);
            }
            if (fixes.length === 1) { num = fixes[0]; valid = true; }
          }
        }
        num = num.replace(/</g, "");
        if (!valid && m[3] === "VNM" && /^[A-Z][0-9OQILSBZ]{7}$/.test(num)) num = num[0] + num.slice(1).replace(/[OQILSBZ]/g, c => CONFUSE[c]);
        if (num.length >= 6) out.numbers.push({ value: num, score: valid ? 8 : 4, kind: "passport" });
        if (!out.nationality) out.nationality = COUNTRY[m[3]] || m[3];
        continue;
      }
      if (/^I[DO]VNM/.test(x.t)) {
        cccdMrzIndex = x.i;
        const head = x.t.slice(5).split("<")[0].replace(/[OQDILSBZG]/g, c => CONFUSE[c]);
        if (/^\d{12,}$/.test(head) && provinceOk(head.slice(-12))) out.numbers.push({ value: head.slice(-12), score: 1, kind: "cccd" });
        continue;
      }
      if (cccdMrzIndex >= 0 && x.i > cccdMrzIndex && /^[A-Z<]+$/.test(x.t)) {
        const name = mrzWords(x.t.split("<<")[0]);
        if (name.split(" ").length >= 2) out.names.push({ value: name, score: 2 });
      }
    }

    // --- Loại giấy tờ ---
    const isPassport = passportMrz || /PASSPORT|HO CHIEU/.test(all);
    const isCccd = /CAN CUOC|CITIZEN|IDENTITY CARD|IDVNM|CONG DAN/.test(all);
    if (isPassport && !isCccd) out.type = "passport"; else if (isCccd) out.type = "cccd";

    // --- Số CCCD 12 chữ số (không phân biệt dấu/hoa thường) ---
    for (let i = 0; i < lines.length; i++) {
      const ctx = `${folded[i - 1] || ""} ${folded[i]} ${folded[i + 1] || ""}`;
      // Cụm bắt đầu và kết thúc bằng chữ số thật; ở giữa cho phép ký tự OCR hay nhầm và khoảng trắng.
      for (const chunk of (folded[i].match(/\d[0-9OQDILSBZG|!\s.\-]{9,}\d/g) || [])) {
        const run = chunk.replace(/[\s.\-]/g, "").replace(/[OQDILSBZG|!]/g, c => CONFUSE[c]);
        if (run.length !== 12 || !provinceOk(run)) continue;
        out.numbers.push({ value: run, score: 3 + (NUMBER_LABEL.test(ctx) ? 4 : 0) + (/^[0-3]$/.test(run[3]) ? 1 : 0), kind: "cccd" });
      }
    }
    // --- Số hộ chiếu theo nhãn ---
    const pm = all.match(/(?:PASSPORT\s*(?:NO|NUMBER|N0)\.?|SO HO CHIEU)[^A-Z0-9]{0,6}([A-Z][0-9OQILSBZ]{6,8}|[A-Z0-9]{7,9})/);
    if (pm) out.numbers.push({ value: pm[1], score: 3, kind: "passport" });

    // --- Họ tên theo nhãn ---
    const labelRe = new RegExp(NAME_LABEL_SRC, "g");
    let labelIdx = -1, labelEnd = 0;
    for (let i = 0; i < folded.length; i++) {
      labelRe.lastIndex = 0; let m, last = null;
      while ((m = labelRe.exec(folded[i]))) last = m;
      if (last) { labelIdx = i; labelEnd = last.index + last[0].length; break; }
    }
    let labelName = "";
    if (labelIdx >= 0) {
      labelName = validNameLine(lines[labelIdx].slice(labelEnd), folded[labelIdx].slice(labelEnd), false);
      for (let j = labelIdx + 1; !labelName && j <= labelIdx + 3 && j < lines.length; j++) {
        if (new RegExp(NAME_LABEL_SRC).test(folded[j])) continue;
        labelName = validNameLine(lines[j], folded[j], false);
      }
    }
    if (labelName) out.names.push({ value: labelName, score: 4 });
    else if (labelIdx < 0 && out.type !== "passport") {
      // Không thấy nhãn: lấy dòng IN HOA giống tên người đầu tiên (điểm thấp).
      for (let i = 0; i < lines.length; i++) {
        const v = validNameLine(lines[i], folded[i], true);
        if (v && v.split(" ").length <= 5) { out.names.push({ value: v, score: 1 }); break; }
      }
    }
    if (!out.nationality && out.type === "cccd") out.nationality = "Việt Nam";
    return out;
  }

  function mergeParsed(list) {
    const merged = { names: [], numbers: [], type: "", nationality: "", address: "" };
    for (const p of list) {
      if (!p) continue;
      merged.names.push(...p.names); merged.numbers.push(...p.numbers);
      if (p.address && !merged.address) merged.address = p.address;
      if (p.type === "passport") merged.type = "passport"; else if (p.type === "cccd" && !merged.type) merged.type = "cccd";
      if (p.nationality && (!merged.nationality || p.nationality !== "Việt Nam")) merged.nationality = merged.nationality || p.nationality;
    }
    return merged;
  }

  function pickBest(merged) {
    const nonAscii = s => (s.match(/[^\x00-\x7F]/g) || []).length;
    const byKey = new Map();
    for (const n of merged.names) {
      const k = fold(n.value), cur = byKey.get(k) || { total: 0, best: null };
      cur.total += n.score;
      if (!cur.best || n.score > cur.best.score || (n.score === cur.best.score && nonAscii(n.value) > nonAscii(cur.best.value))) cur.best = n;
      byKey.set(k, cur);
    }
    const names = [...byKey.values()].sort((a, b) => b.total - a.total);
    const fullName = names[0] ? names[0].best.value : "";

    let wantPassport = merged.type === "passport";
    const pool = merged.numbers.filter(n => wantPassport ? n.kind === "passport" : n.kind === "cccd" || (!merged.type && n.kind === "passport"));
    const nums = new Map();
    for (const n of pool) nums.set(n.value, (nums.get(n.value) || 0) + n.score);
    const ranked = [...nums.entries()].sort((a, b) => b[1] - a[1]);
    let documentNumber = "";
    if (ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1])) documentNumber = ranked[0][0];
    let type = merged.type;
    if (!type && documentNumber) type = /^\d{12}$/.test(documentNumber) ? "cccd" : "passport";
    const nationality = merged.nationality || (type === "cccd" ? "Việt Nam" : "");
    return { fullName, documentNumber, documentType: type, nationality, address: merged.address || "" };
  }
  // ---- pure-end ----

  // ---- Xử lý ảnh ----
  function loadDocumentCanvas(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const longest = Math.max(img.naturalWidth, img.naturalHeight);
        const scale = Math.min(5, 2200 / longest);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c);
      };
      img.onerror = () => reject(new Error("Không đọc được tệp ảnh (định dạng không được trình duyệt hỗ trợ)."));
      img.src = url;
    });
  }
  function rotateCanvas(src, deg) {
    if (!deg) return src;
    const c = document.createElement("canvas"), swap = deg === 90 || deg === 270;
    c.width = swap ? src.height : src.width; c.height = swap ? src.width : src.height;
    const ctx = c.getContext("2d");
    ctx.translate(c.width / 2, c.height / 2); ctx.rotate(deg * Math.PI / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }
  // Ảnh xám kéo giãn tương phản + ảnh nhị phân thích ứng (chịu được bóng/lóa cục bộ).
  function makeDocumentVariants(canvas) {
    const w = canvas.width, h = canvas.height;
    const data = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const gray = new Uint8ClampedArray(w * h), hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) { const g = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0; gray[p] = g; hist[g]++; }
    const total = w * h; let acc = 0, lo = 0, hi = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.02) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.02) { hi = v; break; } }
    const span = Math.max(40, hi - lo);
    for (let p = 0; p < gray.length; p++) gray[p] = Math.max(0, Math.min(255, ((gray[p] - lo) * 255) / span));
    const toCanvas = arr => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const ctx = c.getContext("2d"), frame = ctx.createImageData(w, h);
      for (let p = 0, i = 0; p < arr.length; p++, i += 4) { frame.data[i] = frame.data[i + 1] = frame.data[i + 2] = arr[p]; frame.data[i + 3] = 255; }
      ctx.putImageData(frame, 0, 0); return c;
    };
    const stride = w + 1, integral = new Uint32Array(stride * (h + 1));
    for (let y = 1; y <= h; y++) { let row = 0; for (let x = 1; x <= w; x++) { row += gray[(y - 1) * w + (x - 1)]; integral[y * stride + x] = integral[(y - 1) * stride + x] + row; } }
    const half = Math.max(12, Math.round(Math.min(w, h) / 28)), bin = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - half), y1 = Math.min(h - 1, y + half);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - half), x1 = Math.min(w - 1, x + half);
        const sum = integral[(y1 + 1) * stride + x1 + 1] - integral[y0 * stride + x1 + 1] - integral[(y1 + 1) * stride + x0] + integral[y0 * stride + x0];
        const mean = sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
        bin[y * w + x] = gray[y * w + x] < mean * 0.9 ? 0 : 255;
      }
    }
    return { gray: toCanvas(gray), adaptive: toCanvas(bin) };
  }

  function loadScript(src) {
    return new Promise(resolve => { const s = document.createElement("script"); s.src = src; s.onload = () => resolve(true); s.onerror = () => resolve(false); document.head.appendChild(s); });
  }
  async function ensureTesseract() {
    if (window.Tesseract) return true;
    for (const src of ["https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js", "https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js", "https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js"]) {
      if (await loadScript(src) && window.Tesseract) return true;
    }
    return false;
  }

  // ---- Đọc giấy tờ bằng Gemini qua Supabase Edge Function "ocr-document" ----
  async function imageToJpegBase64(url) {
    const img = await new Promise((resolve, reject) => {
      const i = new Image(); i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Không đọc được tệp ảnh (định dạng không được hỗ trợ)."));
      i.src = url;
    });
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88).split(",")[1];
  }
  async function ocrViaCloud(item) {
    if (cfg.cloudOcr === false || !db) return null;
    const image = await imageToJpegBase64(item.url);
    const call = db.functions.invoke("ocr-document", { body: { image, mime: "image/jpeg" } });
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Quá thời gian chờ Gemini.")), 55000));
    const { data, error } = await Promise.race([call, timeout]);
    if (error) throw new Error(error.message || "Không gọi được hàm OCR.");
    if (!data || !data.ok) throw new Error((data && data.message) || "Hàm OCR báo lỗi.");
    return data.result;
  }
  function cloudToParsed(r) {
    const out = { names: [], numbers: [], type: "", nationality: "", address: "" };
    if (!r || !r.readable) return out;
    out.type = r.document_type === "passport" ? "passport" : r.document_type === "cccd" ? "cccd" : "";
    if (r.full_name) out.names.push({ value: r.full_name.toLocaleUpperCase("vi"), score: 20 });
    if (r.document_number) out.numbers.push({ value: r.document_number, score: 20, kind: out.type === "passport" ? "passport" : "cccd" });
    out.nationality = r.nationality || ""; out.address = r.address || "";
    return out;
  }

  async function processDocumentItem(item) {
    if (item.removed) return;
    const status = $("#ocrStatus");
    const label = `ảnh ${documentItems.indexOf(item) + 1}`;
    item.state = "reading"; renderDocumentThumbs();
    status.textContent = `Đang chuẩn bị đọc ${label}…`;
    // Ưu tiên Gemini (chính xác hơn); lỗi thì tự quay về OCR trên máy.
    try {
      const r = await ocrViaCloud(item);
      if (item.removed) return;
      if (r) {
        item.parsed = cloudToParsed(r); item.cloudNote = r.note || "";
        const got = pickBest(item.parsed);
        item.state = (r.readable && (got.fullName || got.documentNumber)) ? "done" : "empty";
        renderDocumentThumbs(); applyOcr(); updateOcrStatus();
        return;
      }
    } catch (err) {
      console.warn("Gemini OCR lỗi, chuyển sang OCR trên máy:", err);
      item.notice = `Gemini lỗi (${err && err.message ? err.message : "không rõ"}) nên đã dùng OCR trên máy.`;
      status.textContent = item.notice;
    }
    if (!(await ensureTesseract())) {
      item.state = "error"; renderDocumentThumbs();
      status.textContent = "Không tải được thư viện OCR (cần Internet). Bạn vẫn có thể nhập tay họ tên và số giấy tờ; ảnh vẫn được lưu.";
      return;
    }
    let worker = null;
    try {
      const base = await loadDocumentCanvas(item.url);
      worker = await Tesseract.createWorker("vie+eng", 1, {
        logger: m => { if (m.status === "recognizing text" && !item.removed) status.textContent = `Đang đọc ${label}… ${Math.round((m.progress || 0) * 100)}%`; }
      });
      const portrait = base.height > base.width * 1.1;
      const orientations = portrait ? [90, 270] : [0, 180];
      const collected = [];
      const strong = () => { const b = pickBest(mergeParsed(collected)); return !!(b.fullName && b.documentNumber); };
      const any = () => { const b = pickBest(mergeParsed(collected)); return !!(b.fullName || b.documentNumber); };
      for (const deg of orientations) {
        if (item.removed || (deg === orientations[1] && any())) break;
        const variants = makeDocumentVariants(rotateCanvas(base, deg));
        const MRZ_WL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<";
        const attempts = [
          { mrz: 0.32 }, { mrz: 0.55 },
          { img: variants.gray, psm: 3 }, { img: variants.adaptive, psm: 11 }, { img: variants.gray, psm: 11 }
        ];
        for (const a of attempts) {
          if (item.removed || strong()) break;
          let img = a.img, psm = a.psm;
          if (a.mrz) { // cắt phần đáy, nơi có 2-3 dòng MRZ, phóng to và chỉ cho đọc A-Z, 0-9, "<"
            const src = variants.gray, top = Math.round(src.height * (1 - a.mrz)), hh = src.height - top;
            const crop = document.createElement("canvas"); crop.width = src.width; crop.height = hh;
            crop.getContext("2d").drawImage(src, 0, top, src.width, hh, 0, 0, src.width, hh);
            img = crop; psm = 6;
          }
          await worker.setParameters({ tessedit_pageseg_mode: String(psm), preserve_interword_spaces: "1", user_defined_dpi: "300", tessedit_char_whitelist: a.mrz ? MRZ_WL : "" });
          const result = await worker.recognize(img);
          collected.push(parseDocumentText(result.data.text || ""));
        }
      }
      if (item.removed) return;
      item.parsed = mergeParsed(collected);
      const best = pickBest(item.parsed);
      item.state = (best.fullName || best.documentNumber) ? "done" : "empty";
    } catch (err) {
      console.error("Document OCR failed:", err);
      item.state = "error";
      status.textContent = "OCR gặp lỗi: " + (err && err.message ? err.message : "không xác định") + ". Bạn có thể nhập tay; ảnh vẫn được giữ để lưu.";
    } finally {
      if (worker) { try { await worker.terminate(); } catch (_) {} }
    }
    if (item.removed) return;
    renderDocumentThumbs(); applyOcr(); updateOcrStatus();
  }

  function applyOcr() {
    const f = $("#contractForm").elements;
    const best = pickBest(mergeParsed(documentItems.map(i => i.parsed)));
    const targets = { name: [f.new_customer_name, best.fullName], number: [f.new_customer_doc_number, best.documentNumber], type: [f.new_customer_doc_type, best.documentType], nationality: [f.new_customer_nationality, best.nationality], address: [f.new_customer_address, best.address] };
    for (const [key, [field, value]] of Object.entries(targets)) {
      // Chỉ ghi đè ô trống hoặc ô do OCR điền trước đó; không đụng vào chữ người dùng đã gõ.
      if (field.value.trim() === "" || field.value === autoFilled[key]) { field.value = value || ""; autoFilled[key] = value || ""; }
    }
  }
  function updateOcrStatus() {
    const status = $("#ocrStatus");
    if (!documentItems.length) { status.textContent = ""; return; }
    if (documentItems.some(i => i.state === "queued" || i.state === "reading")) return;
    const best = pickBest(mergeParsed(documentItems.map(i => i.parsed)));
    const found = [];
    if (best.fullName) found.push("họ tên");
    if (best.documentNumber) found.push(best.documentType === "passport" ? "số hộ chiếu" : "số CCCD");
    const notices = documentItems.map(i => i.notice).filter(Boolean).join(" ");
    const note = documentItems.map(i => i.cloudNote).filter(Boolean)[0];
    const base = found.length
      ? `Đã đọc được ${found.join(" và ")}${found.length < 2 ? " (phần còn lại hãy nhập tay hoặc thêm ảnh mặt còn lại)" : ""}. Vui lòng đối chiếu với giấy tờ gốc trước khi lưu.`
      : `${note ? note + " " : ""}Chưa đọc được thông tin. Bấm × trên ảnh để xóa, rồi chụp lại: đặt giấy tờ trên nền phẳng, chụp thẳng, đủ sáng, không lóa, thấy đủ 4 góc.`;
    status.textContent = (notices ? notices + " " : "") + base;
  }

  function renderDocumentThumbs() {
    const caption = { queued: "Đang chờ…", reading: "Đang đọc…", done: "Đã đọc ✓", empty: "Chưa đọc được — nên chụp lại", error: "Lỗi OCR — nhập tay" };
    $("#documentThumbs").innerHTML = documentItems.map((item, i) => `
      <figure class="doc-thumb">
        <a href="${item.url}" target="_blank" rel="noopener"><img src="${item.url}" alt="Ảnh giấy tờ ${i + 1}"></a>
        <button type="button" class="doc-remove" data-doc-remove="${item.id}" aria-label="Xóa ảnh ${i + 1}">×</button>
        <figcaption>Ảnh ${i + 1} · ${caption[item.state] || ""}</figcaption>
      </figure>`).join("");
  }
  function resetDocuments() {
    for (const item of documentItems) { item.removed = true; URL.revokeObjectURL(item.url); }
    documentItems = [];
    for (const k of Object.keys(autoFilled)) autoFilled[k] = "";
    ["#customerDocumentImage", "#customerDocumentCamera"].forEach(s => { const el = $(s); if (el) el.value = ""; });
    $("#ocrStatus").textContent = ""; renderDocumentThumbs();
  }
  function removeDocument(id) {
    const item = documentItems.find(i => i.id === id);
    if (!item) return;
    item.removed = true; URL.revokeObjectURL(item.url);
    documentItems = documentItems.filter(i => i !== item);
    renderDocumentThumbs(); applyOcr();
    $("#ocrStatus").textContent = documentItems.length ? "" : "Đã xóa ảnh. Bạn có thể chụp lại.";
    if (documentItems.length) updateOcrStatus();
  }
  function addDocumentFiles(fileList) {
    const status = $("#ocrStatus");
    for (const file of [...fileList]) {
      if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) { status.textContent = "Vui lòng chọn tệp ảnh."; continue; }
      if (documentItems.length >= MAX_DOC_IMAGES) { status.textContent = `Tối đa ${MAX_DOC_IMAGES} ảnh (mặt trước + mặt sau). Hãy bấm × xóa một ảnh trước khi thêm ảnh mới.`; break; }
      if (customerMode === "none") fillCustomerFields(null, "new");
      const item = { id: ++documentSeq, file, url: URL.createObjectURL(file), state: "queued", parsed: null, removed: false };
      documentItems.push(item);
      ocrChain = ocrChain.then(() => processDocumentItem(item)).catch(e => console.error(e));
    }
    renderDocumentThumbs();
  }
  ["#customerDocumentImage", "#customerDocumentCamera"].forEach(sel => {
    $(sel).addEventListener("change", event => {
      const files = [...(event.target.files || [])];
      event.target.value = ""; // cho phép chọn lại đúng ảnh vừa xóa
      if (files.length) addDocumentFiles(files);
    });
  });
  $("#documentThumbs").addEventListener("click", event => {
    const btn = event.target.closest("[data-doc-remove]");
    if (btn) removeDocument(Number(btn.dataset.docRemove));
  });

  async function saveCustomerDocument(file, customerId, contractId = null, index = 0) {
    if (!file || !db || !currentUser) return null;
    const blob = await compressImage(file);
    const path = `${currentUser.id}/customers/${customerId}/${Date.now()}-${index}.${extOf(file, blob)}`;
    const upload = await db.storage.from("rubyride-private").upload(path, blob, { upsert:false, contentType: blob.type || file.type || "image/jpeg" });
    if (upload.error) throw new Error("Tải ảnh giấy tờ lên kho riêng thất bại: " + dbErrorText(upload.error));
    const docType = $("#contractForm").elements.new_customer_doc_type.value || "other";
    const docNumber = $("#contractForm").elements.new_customer_doc_number.value.trim();
    // ocr_status chỉ được phép: pending / reviewed / failed (lỗi cũ: "completed" bị database từ chối)
    const saved = await db.from("customer_documents").insert({
      customer_id: customerId, document_type: docType, storage_path: path,
      extracted_data: { full_name: $("#contractForm").elements.new_customer_name.value.trim(), document_number: docNumber, document_type: docType },
      ocr_status: "reviewed"
    });
    if (saved.error) { await db.storage.from("rubyride-private").remove([path]); throw new Error("Ảnh đã tải lên nhưng chưa ghi được hồ sơ giấy tờ: " + dbErrorText(saved.error)); }
    if (contractId) {
      const linked = await db.from("contract_documents").insert({ contract_id: contractId, document_type: docType, storage_path: path, notes: "Giấy tờ khách hàng đính kèm khi tạo hợp đồng" });
      if (linked.error) console.warn("Không gắn được ảnh vào hợp đồng:", linked.error.message);
    }
    return path;
  }

  $("#contractForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!db || !currentUser) return;
    const form = event.currentTarget, message = $("#contractFormMessage");
    message.textContent = "";
    if (!selectedContractVehicles.size) { message.textContent = "Hãy chọn ít nhất một xe để giao khách."; return; }
    const returnValue = form.elements.planned_return_at.value, plannedReturn = new Date(returnValue);
    const startValue = form.elements.rental_start_at.value, startAt = new Date(startValue);
    if (!startValue || Number.isNaN(startAt.getTime())) { message.textContent = "Vui lòng chọn ngày bắt đầu thuê."; return; }
    if (startAt.getTime() > Date.now() + 5 * 60000) { message.textContent = "Ngày bắt đầu thuê không được ở tương lai."; return; }
    if (!returnValue || Number.isNaN(plannedReturn.getTime()) || plannedReturn.getTime() <= startAt.getTime()) { message.textContent = "Hạn trả phải sau ngày bắt đầu thuê."; return; }
    const creatingNew = customerMode === "new";
    let customerId = customerMode === "existing" ? $("#customerId").value : null;
    const newName = form.elements.new_customer_name.value.trim();
    if (creatingNew && !newName) { message.textContent = "Vui lòng nhập tên khách hàng."; return; }
    if (customerMode === "none" || (!creatingNew && !customerId)) { message.textContent = "Hãy tìm và chọn khách hàng có sẵn hoặc bấm “Thêm khách hàng mới”."; return; }
    const pVehicles = [...selectedContractVehicles.values()].map(item => {
      const obj = { vehicle_id:item.vehicle.id, planned_return_at:plannedReturn.toISOString() };
      const rawRate = String(item.rate ?? "").trim(); if (rawRate !== "") obj.daily_rate = Number(rawRate);
      return obj;
    });
    if (pVehicles.some(v => v.daily_rate !== undefined && (!Number.isFinite(v.daily_rate) || v.daily_rate <= 0))) { message.textContent = "Giá thuê/ngày phải lớn hơn 0."; return; }
    const discount = Number(form.elements.discount_amount.value || 0), advanceReceived = Number(form.elements.advance_received.value || 0);
    if (!Number.isFinite(discount) || !Number.isFinite(advanceReceived) || discount < 0 || advanceReceived < 0) { message.textContent = "Giảm giá hoặc tiền khách thanh toán trước không hợp lệ."; return; }
    const pricing = [...selectedContractVehicles.values()].map(item => vehicleHint(item, contractTiming()));
    if (pricing.every(info => info.amount != null)) {
      const rentalSubtotal = pricing.reduce((sum, info) => sum + info.amount, 0);
      if (discount > rentalSubtotal) { message.textContent = "Giảm giá không được lớn hơn tiền thuê tạm tính."; return; }
      if (advanceReceived > rentalSubtotal - discount) { message.textContent = "Tiền khách thanh toán trước không được lớn hơn tiền thuê sau giảm giá."; return; }
    }
    const save = $("#saveContract"); save.disabled = true; save.textContent = "Đang tạo...";
    let createdCustomerId = null;
    try {
      if (creatingNew) {
        const customerPayload = { full_name:newName, phone:form.elements.new_customer_phone.value.trim() || null, document_type:form.elements.new_customer_doc_type.value || null, document_number:form.elements.new_customer_doc_number.value.trim() || null, nationality:form.elements.new_customer_nationality.value.trim() || null, address:form.elements.new_customer_address.value.trim() || null };
        const createdCustomer = await db.from("customers").insert(customerPayload).select("id").single();
        if (createdCustomer.error) throw createdCustomer.error;
        customerId = createdCustomer.data.id; createdCustomerId = customerId;
      }
      const { data, error } = await db.rpc("v3_create_contract_with_discount", { p_customer_id:customerId, p_vehicles:pVehicles, p_discount_amount:discount, p_advance_received:advanceReceived, p_payment_method:form.elements.payment_method.value, p_notes:form.elements.notes.value.trim() || null, p_rental_start_at:startAt.toISOString() });
      if (error) throw error;
      let customerWarning = "";
      if (!creatingNew) {
        const customerPayload = { full_name:newName, phone:form.elements.new_customer_phone.value.trim() || null, document_type:form.elements.new_customer_doc_type.value || null, document_number:form.elements.new_customer_doc_number.value.trim() || null, nationality:form.elements.new_customer_nationality.value.trim() || null, address:form.elements.new_customer_address.value.trim() || null };
        const updatedCustomer = await db.from("customers").update(customerPayload).eq("id", customerId);
        if (updatedCustomer.error) {
          console.warn("Hợp đồng đã tạo nhưng chưa cập nhật được thông tin khách hàng:", updatedCustomer.error.message);
          customerWarning = " Thông tin hợp đồng đã tạo, nhưng chưa cập nhật được hồ sơ khách hàng: " + dbErrorText(updatedCustomer.error);
        }
      }
      let contractId = data?.contract_id || data?.contract?.id || data?.contract?.contract_id || data?.id || data?.data?.contract_id || null;
      const returnedCodeForLookup = data?.contract_code || data?.contract?.contract_code || data?.data?.contract_code;
      if (!contractId && returnedCodeForLookup) {
        const lookup = await db.from("contracts").select("id").eq("contract_code", returnedCodeForLookup).maybeSingle();
        if (!lookup.error) contractId = lookup.data?.id || null;
      }
      let documentWarning = "";
      for (const [idx, item] of documentItems.entries()) {
        try { await saveCustomerDocument(item.file, customerId, contractId, idx); }
        catch (docError) { documentWarning = " Hợp đồng đã tạo nhưng ảnh giấy tờ chưa lưu được: " + dbErrorText(docError); break; }
      }
      if (contractPhotos.length) {
        if (!contractId) documentWarning += " Không xác định được mã hợp đồng nên ảnh hợp đồng chưa lưu.";
        else for (const [idx, p] of contractPhotos.entries()) {
          try { await saveContractPhoto(p.file, contractId, idx); }
          catch (photoError) { documentWarning += " Ảnh hợp đồng chưa lưu được: " + dbErrorText(photoError); break; }
        }
      }
      $("#contractDialog").close();
      const returnedCode = data?.contract_code || data?.contract?.contract_code || data?.data?.contract_code;
      toast((returnedCode ? `Đã tạo hợp đồng ${returnedCode}${creatingNew ? ` và thêm khách hàng ${newName}` : ""}.` : "Đã tạo hợp đồng thành công.") + customerWarning + (documentWarning ? " Lưu ý:" + documentWarning : ""), customerWarning || documentWarning ? "warn" : "success");
      await loadVehicles(); await loadDashboard(); await loadActiveRentals("#contractList");
    } catch (err) {
      if (createdCustomerId) {
        const cleanup = await db.from("customers").delete().eq("id", createdCustomerId);
        if (cleanup.error) console.warn("Không thể tự dọn khách hàng chưa gắn hợp đồng:", cleanup.error.message);
      }
      reportContractError(form, err);
    }
    finally { save.disabled = false; save.textContent = "Tạo hợp đồng"; }
  });

  function formatMoney(value) { return new Intl.NumberFormat("vi-VN", { maximumFractionDigits:0 }).format(Number(value || 0)) + " ₫"; }
  async function openContractDetail(contractId, navigate = true) {
    activeContractId = contractId;
    const host = $("#contractDetailContent");
    if (currentScreen !== "contract-detail") { if (!navigate) return; go("contract-detail"); }
    host.innerHTML = '<div class="loading-panel">Đang tải chi tiết hợp đồng...</div>';
    const { data: contract, error } = await db.from("contracts")
      .select("id,contract_code,signed_at,status,deposit_required,discount_amount,notes,customer:customers(id,full_name,phone,document_type,document_number,nationality,address)")
      .eq("id", contractId).single();
    if (error) { host.innerHTML = `<div class="error-panel">Không tải được hợp đồng: ${moneySafeText(error.message)}</div>`; return; }
    const [vehicleRes,paymentRes,extensionRes,customerDocsRes,contractDocsRes] = await Promise.all([
      db.from("contract_vehicles").select("id,vehicle_id,notes,rental_start_at,planned_return_at,actual_return_at,daily_rate,billable_days,line_total,status,vehicle:vehicles(vehicle_code,model,license_plate,vehicle_type)").eq("contract_id",contractId).order("rental_start_at"),
      db.from("payments").select("id,payment_type,direction,amount,payment_method,paid_at,notes,contract_vehicle_id").eq("contract_id",contractId).order("paid_at"),
      db.from("extensions").select("id,contract_vehicle_id,old_return_at,new_return_at,additional_days,additional_amount").in("contract_vehicle_id", (await db.from("contract_vehicles").select("id").eq("contract_id",contractId)).data?.map(x=>x.id) || []),
      db.from("customer_documents").select("id,document_type,storage_path,extracted_data").eq("customer_id",contract.customer?.id || "00000000-0000-0000-0000-000000000000"),
      db.from("contract_documents").select("id,document_type,storage_path,notes").eq("contract_id",contractId)
    ]);
    const criticalQueryError = vehicleRes.error || paymentRes.error || extensionRes.error;
    if (criticalQueryError) { host.innerHTML = `<div class="error-panel">Không tải đủ dữ liệu hợp đồng: ${moneySafeText(criticalQueryError.message)}</div>`; return; }
    const vehiclesForContract = vehicleRes.data || [], payments = paymentRes.data || [], extensions = extensionRes.data || [];
    const contractDocs = contractDocsRes.data || [];
    const contractPhotoDocs = contractDocs.filter(d => d.document_type === "contract_photo");
    const idDocs = [...new Map([...contractDocs.filter(d => d.document_type !== "contract_photo"), ...(customerDocsRes.data || [])].map(d => [d.storage_path, d])).values()];
    const signDoc = async doc => ({ ...doc, url: ((await db.storage.from("rubyride-private").createSignedUrl(doc.storage_path, 3600)).data || {}).signedUrl || null });
    const signedContractPhotos = await Promise.all(contractPhotoDocs.map(signDoc));
    const signedIdDocs = await Promise.all(idDocs.map(signDoc));
    const thumbHtml = (d, deletable) => d.url
      ? `<figure class="doc-thumb"><a href="${d.url}" target="_blank" rel="noopener"><img src="${d.url}" alt="Ảnh" loading="lazy"></a>${deletable ? `<button type="button" class="doc-remove" data-del-photo="${d.id}" data-path="${moneySafeText(d.storage_path)}" aria-label="Xóa ảnh">×</button>` : ""}</figure>`
      : '<small class="muted">Không tạo được liên kết xem ảnh.</small>';
    // Xe đã trả: line_total đã tính theo số ngày thực tế (gồm cả phần gia hạn) nên không cộng thêm tiền gia hạn lần nữa.
    const extByVehicle = new Map();
    extensions.forEach(e => extByVehicle.set(e.contract_vehicle_id, (extByVehicle.get(e.contract_vehicle_id) || 0) + Number(e.additional_amount || 0)));
    const rentalSubtotal = vehiclesForContract.reduce((sum,v)=>sum+Number(v.line_total || 0),0);
    const extensionTotal = vehiclesForContract.reduce((sum,v)=>sum+(v.status === "returned" ? 0 : (extByVehicle.get(v.id) || 0)),0);
    const discountAmount = Number(contract.discount_amount || 0);
    const customerRefund = payments.filter(p=>p.direction === "out" && p.payment_type === "refund").reduce((sum,p)=>sum+Number(p.amount||0),0);
    const contractTotal = Math.max(0, Math.max(0, rentalSubtotal - discountAmount) + extensionTotal - customerRefund);
    const received = payments.filter(p=>p.direction === "in").reduce((sum,p)=>sum+Number(p.amount||0),0);
    const depositNet = payments.filter(p=>p.payment_type === "deposit").reduce((sum,p)=>sum+(p.direction === "in" ? Number(p.amount||0) : -Number(p.amount||0)),0);
    const depositRefunded = payments.filter(p=>p.direction === "out" && p.payment_type === "deposit").reduce((sum,p)=>sum+Number(p.amount||0),0);
    const netPaid = received - depositRefunded, balance = contractTotal - netPaid;
    const customer = contract.customer || {};
    host.innerHTML = `
      <div class="detail-contract-head"><div><p class="eyebrow">CHI TIẾT GIAO DỊCH</p><div class="head-row"><h2>${moneySafeText(contract.contract_code)}</h2><button type="button" class="icon-act" data-edit-contract title="Chỉnh sửa hợp đồng" aria-label="Chỉnh sửa hợp đồng">${ICON.edit}</button><button type="button" class="icon-act danger" data-delete-contract title="Xóa hợp đồng" aria-label="Xóa hợp đồng">${ICON.trash}</button></div><span class="status-pill ${contract.status === "active" ? "status-rented" : "status-available"}">${contract.status === "active" ? "Đang hoạt động" : contract.status === "completed" ? "Đã hoàn tất" : "Đã hủy"}</span></div><small>Ngày tạo: ${formatDateTime(contract.signed_at)}</small></div>
      <section class="detail-section"><h3>Khách hàng</h3><div class="detail-grid"><div><small>Họ tên</small><b>${moneySafeText(customer.full_name || "—")}</b></div><div><small>Điện thoại</small><b>${moneySafeText(customer.phone || "—")}</b></div></div>
        <details class="detail-accordion"><summary><span>Thông tin giấy tờ & địa chỉ</span></summary><div class="detail-accordion-content"><div class="detail-grid"><div><small>Loại giấy tờ</small><b>${moneySafeText(({cccd:"CCCD",passport:"Passport",other:"Khác"})[customer.document_type] || customer.document_type || "—")}</b></div><div><small>Số giấy tờ</small><b>${moneySafeText(customer.document_number || "—")}</b></div><div><small>Quốc tịch</small><b>${moneySafeText(customer.nationality || "—")}</b></div><div><small>Địa chỉ</small><b>${moneySafeText(customer.address || "—")}</b></div></div></div></details>
      </section>
      <section class="detail-section"><h3>Xe (${vehiclesForContract.length})</h3>${vehiclesForContract.map(v=>{const car=v.vehicle||{};return `<div class="detail-vehicle"><div><b>${moneySafeText(car.vehicle_code || "Xe")}</b><small>${moneySafeText([car.model,car.license_plate].filter(Boolean).join(" · "))}</small><small>Thuê từ: ${formatDateFull(v.rental_start_at)}</small><small>Hạn trả: <b>${formatDateFull(v.planned_return_at)}</b></small><small>${v.actual_return_at ? "Đã trả: "+formatDateFull(v.actual_return_at) : "Đang thuê"} · ${v.billable_days || 0} ngày · ${formatMoney(v.daily_rate)}/ngày</small>${v.notes ? `<small class="muted" style="white-space:pre-line">${moneySafeText(v.notes)}</small>` : ""}</div><span class="status-pill ${v.status === "active" ? "status-rented" : "status-available"}">${v.status === "active" ? "Đang thuê" : "Đã trả"}</span>${v.status === "active" && contract.status === "active" ? `<div class="detail-vehicle-actions"><button type="button" class="secondary" data-extend-vehicle="${v.id}">Gia hạn</button><button type="button" class="secondary" data-return-vehicle="${v.id}">Trả xe</button><button type="button" class="secondary" data-swap-vehicle="${v.id}" data-vehicle-id="${v.vehicle_id || ""}" data-code="${moneySafeText(car.vehicle_code || "Xe")}">${ICON.swap}Đổi xe</button></div>` : ""}</div>`}).join("")}</section>
      <section class="detail-section"><h3>Thanh toán & công nợ</h3><div class="financial-grid"><div><small>Giá trị hợp đồng</small><b>${formatMoney(contractTotal)}</b></div><div><small>Giảm giá</small><b>${formatMoney(discountAmount)}</b></div><div><small>Hoàn tiền cho khách</small><b>${formatMoney(customerRefund)}</b></div><div><small>Tổng đã thu</small><b>${formatMoney(netPaid)}</b></div><div><small>Còn phải thu</small><b class="${balance>0?"amount-due":"amount-ok"}">${formatMoney(Math.max(0,balance))}</b></div><div><small>Trạng thái thanh toán</small><b class="${balance>0?"amount-due":"amount-ok"}">${balance>0 ? "Chưa thanh toán đủ" : "Đã thanh toán"}</b></div>${Number(contract.deposit_required || 0) > 0 ? `<div><small>Cọc yêu cầu (hợp đồng cũ)</small><b>${formatMoney(contract.deposit_required)}</b></div>` : ""}<div><small>Đang giữ cọc</small><b>${formatMoney(depositNet)}</b></div></div>
      ${payments.length ? `<details class="detail-accordion"><summary><span>Lịch sử giao dịch</span><small>${payments.length} giao dịch</small></summary><div class="detail-accordion-content"><div class="payment-list">${payments.map(p=>`<div><span>${p.direction === "in" ? "＋ Thu" : "− Hoàn"} · ${moneySafeText(({deposit:"Tiền cọc",rental:"Tiền thuê",refund:"Hoàn tiền cho khách",other:"Khác"})[p.payment_type] || p.payment_type)}</span><b>${formatMoney(p.amount)}</b><small>${formatDateTime(p.paid_at)} · ${moneySafeText(p.payment_method || "")}</small></div>`).join("")}</div></div></details>` : '<small class="muted detail-empty-history">Chưa có giao dịch.</small>'}
      <details class="detail-accordion"><summary><span>Ghi nhận khoản thu</span><small>Thu tiền thuê, cọc hoặc khoản khác</small></summary><div class="detail-accordion-content">
        <form id="addPaymentForm" class="detail-action-form"><h4>Thông tin khoản thu</h4><div class="form-row"><label>Loại khoản thu<select name="payment_type"><option value="rental">Tiền thuê</option><option value="deposit">Tiền cọc</option><option value="other">Khác</option></select></label><label>Số tiền (₫)<input name="amount" type="number" min="0" step="1000" required></label><label>Phương thức<select name="payment_method"><option value="cash">Tiền mặt</option><option value="bank_transfer">Chuyển khoản</option><option value="card">Thẻ</option><option value="other">Khác</option></select></label></div><label>Ghi chú<input name="notes" placeholder="Ví dụ: Khách thanh toán tiền thuê"></label><button class="primary" type="submit">Ghi nhận thanh toán</button><p class="form-message" id="paymentMessage"></p></form>
      </div></details></section>
      ${extensions.length ? `<details class="detail-section detail-accordion"><summary><span>Lịch sử gia hạn</span><small>${extensions.length} lần</small></summary><div class="detail-accordion-content">${extensions.map(e=>`<div class="extension-row"><span>${formatDateFull(e.old_return_at)} → <b>${formatDateFull(e.new_return_at)}</b></span><b>+${e.additional_days || 0} ngày · ${formatMoney(e.additional_amount)}</b></div>`).join("")}</div></details>` : ""}
      <details class="detail-section detail-accordion"><summary><span>Ảnh & giấy tờ</span><small>${signedContractPhotos.length + signedIdDocs.length} tệp</small></summary><div class="detail-accordion-content">
        <div class="detail-document-group"><h4>Ảnh hợp đồng (${signedContractPhotos.length})</h4><div class="doc-thumbs">${signedContractPhotos.map(d => thumbHtml(d, true)).join("") || '<small class="muted">Chưa có ảnh hợp đồng.</small>'}</div>
          <div class="upload-buttons"><label class="upload-button">📷 Chụp ảnh<input id="detailPhotoCamera" type="file" accept="image/*" capture="environment"></label><label class="upload-button">🖼️ Chọn ảnh<input id="detailPhotoGallery" type="file" accept="image/*" multiple></label></div><p id="detailPhotoMsg" class="form-message"></p></div>
        <div class="detail-document-group"><h4>Giấy tờ khách hàng (${signedIdDocs.length})</h4><div class="doc-thumbs">${signedIdDocs.map(d => thumbHtml(d, false)).join("") || '<small class="muted">Chưa có giấy tờ.</small>'}</div></div>
      </div></details>
      <details class="detail-section detail-accordion notes-box"><summary><span>Ghi chú</span><small>${contract.notes ? "Đã có ghi chú" : "Chưa có ghi chú"}</small></summary><div class="detail-accordion-content"><textarea id="detailNotes" rows="3" placeholder="Ghi chú cần lưu ý cho hợp đồng...">${moneySafeText(contract.notes || "")}</textarea><div class="dialog-actions"><button type="button" class="primary notes-save-button" id="saveDetailNotes">${ICON.save}Lưu ghi chú</button></div></div></details>
      <p id="detailActionMessage" class="form-message"></p>`;
    const payForm = $("#addPaymentForm");
    if (payForm) payForm.addEventListener("submit", async event => {
      event.preventDefault(); const amount=Number(payForm.elements.amount.value);
      if (!Number.isFinite(amount)||amount<=0) return;
      const button=payForm.querySelector("button[type=submit]"); button.disabled=true;
      const {error:payError}=await db.rpc("v3_add_contract_payment",{p_contract_id:contractId,p_amount:amount,p_payment_method:payForm.elements.payment_method.value,p_notes:payForm.elements.notes.value.trim()||null,p_payment_type:payForm.elements.payment_type.value});
      button.disabled=false;
      if(payError){$("#paymentMessage").textContent="Không ghi nhận được thanh toán: "+dbErrorText(payError);return;}
      toast("Đã ghi nhận khoản thanh toán."); await openContractDetail(contractId, false); await loadActiveRentals("#contractList");
    });
    const photoMsg = $("#detailPhotoMsg");
    ["#detailPhotoCamera", "#detailPhotoGallery"].forEach(sel => { const el = $(sel); if (el) el.addEventListener("change", async ev => {
      const files = [...(ev.target.files || [])]; ev.target.value = ""; if (!files.length) return;
      photoMsg.textContent = "Đang lưu ảnh...";
      try { for (const [i, f] of files.entries()) await saveContractPhoto(f, contractId, i); toast("Đã lưu ảnh hợp đồng."); await openContractDetail(contractId, false); }
      catch (err) { photoMsg.textContent = err.message || "Không lưu được ảnh."; }
    }); });
    host.querySelectorAll("[data-del-photo]").forEach(btn => btn.addEventListener("click", async () => {
      if (!(await confirmAction({ title: "Xóa ảnh hợp đồng?", message: "Ảnh sẽ bị xóa vĩnh viễn khỏi hợp đồng này.", confirmText: "Xóa ảnh", danger: true }))) return;
      const del = await db.from("contract_documents").delete().eq("id", btn.dataset.delPhoto);
      if (del.error) { photoMsg.textContent = "Không xóa được ảnh: " + dbErrorText(del.error); return; }
      const rm = await db.storage.from("rubyride-private").remove([btn.dataset.path]); if (rm.error) console.warn("Chưa xóa được tệp ảnh:", rm.error.message);
      toast("Đã xóa ảnh."); await openContractDetail(contractId, false);
    }));
    const editBtn = host.querySelector("[data-edit-contract]");
    if (editBtn) editBtn.addEventListener("click", () => openEditContract(contract, customer, vehiclesForContract, contractId));
    const deleteBtn = host.querySelector("[data-delete-contract]");
    if (deleteBtn) deleteBtn.addEventListener("click", async () => {
      if (!(await confirmAction({
        title: "Xóa hợp đồng vĩnh viễn?",
        message: `Hợp đồng ${contract.contract_code || ""}, các lượt thuê, gia hạn, thanh toán và ảnh hợp đồng sẽ bị xóa. Xe đang thuê sẽ được trả về trạng thái Đang rảnh. Hồ sơ khách hàng và giấy tờ khách vẫn được giữ lại. Thao tác này không thể hoàn tác.`,
        confirmText: "Xóa hợp đồng",
        danger: true
      }))) return;
      deleteBtn.disabled = true;
      const message = $("#detailActionMessage");
      message.textContent = "Đang xóa hợp đồng...";
      let contractDeleted = false;
      try {
        const docs = await db.from("contract_documents").select("document_type,storage_path").eq("contract_id", contractId);
        if (docs.error) throw new Error("Không xác định được ảnh cần dọn: " + dbErrorText(docs.error));
        const photoDocs = (docs.data || []).filter(doc => doc.document_type === "contract_photo" && doc.storage_path);
        const photoPrefix = `${currentUser.id}/contracts/${contractId}/`;
        if (photoDocs.some(doc => !doc.storage_path.startsWith(photoPrefix))) {
          throw new Error("Đường dẫn ảnh hợp đồng không hợp lệ; hợp đồng chưa bị xóa để bảo vệ tệp lưu trữ.");
        }
        const photoPaths = [...new Set(photoDocs.map(doc => doc.storage_path))];
        const { error } = await db.rpc("v3_delete_contract", { p_contract_id: contractId });
        if (error) throw new Error(dbErrorText(error));
        contractDeleted = true;
        let photoCleanupError = null;
        if (photoPaths.length) {
          const cleanup = await db.storage.from("rubyride-private").remove(photoPaths);
          photoCleanupError = cleanup.error;
        }
        activeContractId = null;
        host.innerHTML = "";
        go("contracts");
        await loadActiveRentals("#contractList");
        await loadDashboard();
        if (photoCleanupError) {
          toast("Đã xóa hợp đồng, nhưng chưa dọn được ảnh hợp đồng khỏi kho lưu trữ: " + dbErrorText(photoCleanupError), "error");
        } else {
          toast("Đã xóa hợp đồng và dữ liệu liên quan.");
        }
      } catch (error) {
        if (contractDeleted) {
          activeContractId = null;
          host.innerHTML = "";
          go("contracts");
          toast("Hợp đồng đã được xóa, nhưng có lỗi khi dọn ảnh hoặc làm mới dữ liệu: " + dbErrorText(error), "error");
          return;
        }
        message.textContent = "Không xóa được hợp đồng: " + dbErrorText(error);
        deleteBtn.disabled = false;
      }
    });
    host.querySelectorAll("[data-swap-vehicle]").forEach(b => b.addEventListener("click", () => openSwapDialog(b.dataset.swapVehicle, contractId, b.dataset.code, b.dataset.vehicleId)));
    const saveNotes = $("#saveDetailNotes");
    if (saveNotes) saveNotes.addEventListener("click", async () => {
      saveNotes.disabled = true;
      const { error: nErr } = await db.from("contracts").update({ notes: $("#detailNotes").value.trim() || null }).eq("id", contractId);
      saveNotes.disabled = false;
      if (nErr) { $("#detailActionMessage").textContent = "Không lưu được ghi chú: " + dbErrorText(nErr); return; }
      toast("Đã lưu ghi chú."); loadActiveRentals("#contractList"); loadActiveRentals("#homeActiveRentals");
    });
    host.querySelectorAll("[data-extend-vehicle]").forEach(button=>button.addEventListener("click",()=>openExtensionDialog(button.dataset.extendVehicle,contractId)));
    host.querySelectorAll("[data-return-vehicle]").forEach(button=>button.addEventListener("click",()=>returnContractVehicle(button.dataset.returnVehicle,contractId)));
  }

  function returnContractVehicle(contractVehicleId, contractId) {
    const form=$("#returnForm");form.reset();
    form.elements.contract_vehicle_id.value=contractVehicleId;form.elements.contract_id.value=contractId;
    form.elements.refund_deposit.value="0";form.elements.refund_customer.value="0";$("#returnMessage").textContent="";$("#returnDialog").showModal();
    $("#returnPaymentHint").textContent="Đang kiểm tra công nợ hợp đồng...";
    loadReturnPaymentHint(contractVehicleId, contractId);
  }

  async function loadReturnPaymentHint(contractVehicleId, contractId) {
    const hint=$("#returnPaymentHint");
    try {
      const [contractRes,vehicleRes,paymentRes,extensionRes]=await Promise.all([
        db.from("contracts").select("discount_amount").eq("id",contractId).single(),
        db.from("contract_vehicles").select("id,status,line_total").eq("contract_id",contractId),
        db.from("payments").select("direction,amount,payment_type").eq("contract_id",contractId),
        db.from("extensions").select("contract_vehicle_id,additional_amount").in("contract_vehicle_id",(await db.from("contract_vehicles").select("id").eq("contract_id",contractId)).data?.map(item=>item.id)||[])
      ]);
      const error=contractRes.error||vehicleRes.error||paymentRes.error||extensionRes.error;
      if(error) throw error;
      const vehicles=vehicleRes.data||[], payments=paymentRes.data||[], extensions=extensionRes.data||[];
      const extensionByVehicle=new Map();
      extensions.forEach(extension=>extensionByVehicle.set(extension.contract_vehicle_id,(extensionByVehicle.get(extension.contract_vehicle_id)||0)+Number(extension.additional_amount||0)));
      const rentalSubtotal=vehicles.reduce((sum,vehicle)=>sum+Number(vehicle.line_total||0),0);
      const extensionTotal=vehicles.reduce((sum,vehicle)=>sum+(vehicle.status==="returned"?0:(extensionByVehicle.get(vehicle.id)||0)),0);
      const refunded=payments.filter(payment=>payment.direction==="out"&&payment.payment_type==="refund").reduce((sum,payment)=>sum+Number(payment.amount||0),0);
      const contractTotal=Math.max(0,Math.max(0,rentalSubtotal-Number(contractRes.data?.discount_amount||0))+extensionTotal-refunded);
      const received=payments.filter(payment=>payment.direction==="in").reduce((sum,payment)=>sum+Number(payment.amount||0),0);
      const depositRefunded=payments.filter(payment=>payment.direction==="out"&&payment.payment_type==="deposit").reduce((sum,payment)=>sum+Number(payment.amount||0),0);
      const balance=Math.max(0,contractTotal-(received-depositRefunded));
      hint.textContent=balance>0
        ? `Khách cần thanh toán trước khi trả xe. Còn thiếu: ${formatMoney(balance)}.`
        : "Hợp đồng đã thanh toán đủ. Có thể xác nhận trả xe.";
      hint.dataset.contractBalance=String(balance);
    } catch(error) {
      hint.textContent="Không kiểm tra được công nợ. Vui lòng thử lại.";
    }
  }

  $("#returnForm").elements.refund_customer.addEventListener("input", event=>{
    const hint=$("#returnPaymentHint");
    const base=Number(hint.dataset.contractBalance||0);
    if(!base) return;
    const refund=Number(event.currentTarget.value||0);
    const outstanding=Math.max(0,base-refund);
    hint.textContent=outstanding>0
      ? `Khách cần thanh toán trước khi trả xe. Còn thiếu: ${formatMoney(outstanding)}.`
      : "Hợp đồng đã thanh toán đủ. Có thể xác nhận trả xe.";
  });

  $("#returnForm").addEventListener("submit",async event=>{
    event.preventDefault();const form=event.currentTarget;
    const vehicleId=form.elements.contract_vehicle_id.value,contractId=form.elements.contract_id.value,refund=Number(form.elements.refund_deposit.value||0),refundCustomer=Number(form.elements.refund_customer.value||0);
    if(!Number.isFinite(refund)||refund<0){$("#returnMessage").textContent="Số tiền hoàn cọc không hợp lệ.";return;}
    if(!Number.isFinite(refundCustomer)||refundCustomer<0){$("#returnMessage").textContent="Số tiền hoàn tiền cho khách không hợp lệ.";return;}
    const hint=$("#returnPaymentHint");
    const outstanding=Math.max(0,Number(hint.dataset.contractBalance||0)-refundCustomer);
    if(outstanding>0){
      $("#returnMessage").textContent=`Khách cần thanh toán ${formatMoney(outstanding)} trước khi trả xe.`;
      return;
    }
    if(!(await confirmAction({ title: "Xác nhận trả xe?", message: "Xe sẽ chuyển về trạng thái Đang rảnh và hợp đồng được cập nhật.", confirmText: "Đã trả xe" })))return;
    const button=$("#saveReturn");button.disabled=true;
    const {error}=await db.rpc("v3_return_contract_vehicle",{p_contract_vehicle_id:vehicleId,p_refund_deposit:refund,p_refund_method:form.elements.refund_method.value,p_refund_customer:refundCustomer,p_refund_customer_method:form.elements.refund_customer_method.value});
    button.disabled=false;
    if(error){$("#returnMessage").textContent="Không thể xác nhận trả xe: "+dbErrorText(error);return;}
    $("#returnDialog").close();toast("Đã xác nhận trả xe và cập nhật trạng thái xe.");await openContractDetail(contractId, false);await loadVehicles();await loadDashboard();await loadActiveRentals("#contractList");
  });

  function handleRentalCardClick(event) {
    const extendButton = event.target.closest("[data-rental-extend]");
    if (extendButton) {
      openExtensionDialog(extendButton.dataset.rentalExtend, extendButton.dataset.contractId);
      return;
    }
    const returnButton = event.target.closest("[data-rental-return]");
    if (returnButton) {
      returnContractVehicle(returnButton.dataset.rentalReturn, returnButton.dataset.contractId);
      return;
    }
    const card = event.target.closest("[data-open-contract]");
    if (card) openContractDetail(card.dataset.openContract);
  }
  ["#contractList", "#homeActiveRentals", "#calendarList"].forEach(selector => {
    $(selector).addEventListener("click", handleRentalCardClick);
  });
  $("#closeExtensionDialog").addEventListener("click",()=>$("#extensionDialog").close());
  $("#cancelExtension").addEventListener("click",()=>$("#extensionDialog").close());
  $("#closeReturnDialog").addEventListener("click",()=>$("#returnDialog").close());
  $("#cancelReturn").addEventListener("click",()=>$("#returnDialog").close());

  function openVehicleDialog(vehicle = null) {
    editingVehicleId = vehicle?.id || null;
    const form = $("#vehicleForm"); form.reset(); clearFormErrors(form);
    $("#vehicleDialogTitle").textContent = vehicle ? "Chỉnh sửa xe" : "Thêm xe mới";
    $("#vehicleFormMessage").textContent = "";
    const sel = form.elements.status, locked = !!vehicle && vehicle.status === "rented";
    sel.innerHTML = locked ? '<option value="rented">Đang thuê</option>'
      : '<option value="available">Đang rảnh</option><option value="maintenance">Bảo trì</option><option value="inactive">Ngừng hoạt động</option>';
    sel.disabled = locked; $("#vehicleStatusHint").classList.toggle("hidden", !locked);
    if (vehicle) {
      for (const key of ["vehicle_code","license_plate","color","trunk_code","chassis_number","vehicle_type","battery_percent","notes"]) {
        if (form.elements[key]) form.elements[key].value = vehicle[key] ?? "";
      }
      sel.value = vehicle.status && [...sel.options].some(o => o.value === vehicle.status) ? vehicle.status : "available";
    } else {
      sel.value = "available";
    }
    form.elements.model.value = canonicalVehicleModel(vehicle?.model);
    $("#vehicleDialog").showModal();
  }

  $("#vehicleForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db || !currentUser) return;
    const form = event.currentTarget, msg = $("#vehicleFormMessage"); msg.textContent = "";
    const rawBattery = form.elements.battery_percent.value;
    const selectedModel = form.elements.model.value;
    const payload = {
      vehicle_code: form.elements.vehicle_code.value.trim(),
      model: selectedModel || null,
      license_plate: form.elements.license_plate.value.trim() || null,
      color: form.elements.color.value.trim() || null,
      trunk_code: form.elements.trunk_code.value.trim() || null,
      chassis_number: form.elements.chassis_number.value.trim() || null,
      vehicle_type: form.elements.vehicle_type.value.trim() || null,
      battery_percent: rawBattery === "" ? null : Number(rawBattery),
      status: form.elements.status.value,
      notes: form.elements.notes.value.trim() || null
    };
    const save = $("#saveVehicle"); save.disabled = true; save.textContent = "Đang lưu...";
    let result;
    if (editingVehicleId) result = await db.from("vehicles").update(payload).eq("id", editingVehicleId).select("id").single();
    else result = await db.from("vehicles").insert(payload).select("id").single();
    save.disabled = false; save.textContent = "Lưu xe";
    if (result.error) { showServerError(form, result.error, msg); return; }
    const wasEdit = !!editingVehicleId;
    $("#vehicleDialog").close();
    toast(wasEdit ? `Đã cập nhật xe ${payload.vehicle_code}.` : `Đã thêm xe ${payload.vehicle_code} thành công.`);
    await loadVehicles();
  });

  $("#addVehicle").addEventListener("click", () => openVehicleDialog());
  $("#closeVehicleDialog").addEventListener("click", () => $("#vehicleDialog").close());
  $("#cancelVehicle").addEventListener("click", () => $("#vehicleDialog").close());
  $("#vehicleList").addEventListener("click", async (event) => {
    const edit = event.target.closest("[data-edit-vehicle]"), del = event.target.closest("[data-delete-vehicle]");
    if (edit) { const vehicle = vehicles.find(v => v.id === edit.dataset.editVehicle); if (vehicle) openVehicleDialog(vehicle); return; }
    if (!del) return;
    const vehicle = vehicles.find(v => v.id === del.dataset.deleteVehicle); if (!vehicle) return;
    if (vehicle.status === "rented") { toast(`Xe ${vehicle.vehicle_code} đang được thuê nên chưa xóa được. Hãy trả xe trước.`, "error"); return; }
    const ok = await confirmAction({ title: "Xóa xe?", message: `Bạn có chắc chắn muốn xóa xe ${vehicle.vehicle_code}? Thao tác này không thể hoàn tác.`, confirmText: "Xóa xe", danger: true });
    if (!ok) return;
    const { error } = await db.from("vehicles").delete().eq("id", vehicle.id);
    if (error) { toast(friendlyError(error, { fk: `Xe ${vehicle.vehicle_code} đã có lịch sử hợp đồng nên không xóa được. Bạn có thể chuyển trạng thái sang “Ngừng hoạt động” để ẩn khỏi danh sách cho thuê.` }).message, "error"); return; }
    toast(`Đã xóa xe ${vehicle.vehicle_code}.`);
    await loadVehicles();
  });
  $("#vehicleStatusSelect").addEventListener("change", e => setVehicleFilter(e.target.value));
  $("#vehicleSearch").addEventListener("input", renderVehicles);
  $("#vehicleSearchClear").addEventListener("click", () => { $("#vehicleSearch").value = ""; renderVehicles(); $("#vehicleSearch").focus(); });

  document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => go(button.dataset.go, button.dataset.filter || null)));
  $("#menuOpen").addEventListener("click", openDrawer);
  $("#menuClose").addEventListener("click", closeDrawer);
  $("#backdrop").addEventListener("click", closeDrawer);
  $("#accountButton").addEventListener("click", () => go("more"));
  $("#logoutButton").addEventListener("click", async () => {
    if (!db) return;
    const { error } = await db.auth.signOut();
    if (error) toast("Đăng xuất chưa thành công: " + dbErrorText(error));
  });

  const now = new Date(), padDate = value => String(value).padStart(2, "0");
  const todayDmy = `${padDate(now.getDate())}/${padDate(now.getMonth() + 1)}/${now.getFullYear()}`;
  $("#todayText").textContent = `${now.toLocaleDateString("vi-VN", { weekday:"long" })}, ${todayDmy}`;
  $("#todayDate").textContent = todayDmy;
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
  }
  // ======================= LỖI DATABASE THÂN THIỆN =======================
  function friendlyError(err, opts = {}) {
    const raw = String((err && err.message) || err || "").trim(); let x;
    if (/idx_v3_one_active_rental_per_vehicle/i.test(raw)) return { message: "Xe này đang có hợp đồng thuê chưa trả. Hãy trả xe ở hợp đồng cũ trước khi cho thuê tiếp." };
    if (/vehicles_status_check/i.test(raw)) return { message: "Trạng thái xe không hợp lệ. Vui lòng chọn lại trạng thái.", field: "status" };
    if (/duplicate key|unique constraint/i.test(raw)) {
      if (/vehicle_code/i.test(raw)) return { message: "Mã xe này đã tồn tại. Vui lòng nhập mã khác.", field: "vehicle_code" };
      if (/plate/i.test(raw)) return { message: "Biển số này đã tồn tại.", field: "license_plate" };
      if (/contract_code/i.test(raw)) return { message: "Mã hợp đồng bị trùng. Vui lòng thử lại." };
      return { message: "Thông tin này đã tồn tại trong hệ thống, không thể thêm trùng." };
    }
    if (/battery/i.test(raw) && /check constraint/i.test(raw)) return { message: "Pin phải từ 0 đến 100.", field: "battery_percent" };
    if (/foreign key/i.test(raw)) return { message: opts.fk || "Dữ liệu này đang được dùng ở nơi khác nên không thể xóa hoặc thay đổi." };
    if (/row-level security|permission denied/i.test(raw)) return { message: "Bạn không có quyền thực hiện thao tác này. Hãy đăng xuất rồi đăng nhập lại." };
    if (/jwt|refresh token|not authenticated|invalid token/i.test(raw)) return { message: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại." };
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) return { message: "Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại." };
    if (/invalid login credentials/i.test(raw)) return { message: "Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại." };
    if (/email not confirmed/i.test(raw)) return { message: "Email này chưa được xác nhận. Hãy kiểm tra hộp thư để xác nhận." };
    if (/rate limit|too many requests|over_email_send_rate_limit/i.test(raw)) return { message: "Bạn thao tác quá nhiều lần. Vui lòng đợi một lúc rồi thử lại." };
    if (/signups? not allowed|signup is disabled/i.test(raw)) return { message: "Hệ thống đã tắt đăng ký tài khoản mới." };
    if (/payload too large|exceeded the maximum allowed size|too large/i.test(raw)) return { message: "Tệp ảnh quá lớn. Hãy chụp lại hoặc chọn ảnh nhỏ hơn." };
    if (/bucket not found/i.test(raw)) return { message: "Kho lưu trữ ảnh chưa được tạo trên Supabase." };
    if (/resource already exists|already exists/i.test(raw) && !/function/i.test(raw)) return { message: "Tệp này đã tồn tại, hãy thử lại." };
    if (/vehicle_model.*(column|schema cache)|column .*vehicle_model.*does not exist/i.test(raw)) return { message: "Database chưa có cột giá theo dòng xe. Hãy chạy file SUPABASE_MODEL_PRICE_RULES.sql trong Supabase SQL Editor." };
    if (/v3_delete_contract/i.test(raw) && /Could not find the function|schema cache|does not exist/i.test(raw)) return { message: "Database chưa có chức năng xóa hợp đồng. Hãy chạy file SUPABASE_DELETE_CONTRACT.sql trong Supabase SQL Editor." };
    if (/Could not find the function|schema cache|does not exist/i.test(raw)) return { message: "Database chưa có hàm xử lý này. Hãy chạy file SUPABASE_CONTRACT_OPERATIONS.sql trong Supabase SQL Editor (xem README)." };
    if ((x = raw.match(/null value in column "([^"]+)"/i))) return { message: `Thiếu thông tin bắt buộc (${x[1]}).` };
    if (/invalid input syntax/i.test(raw)) return { message: "Dữ liệu nhập không đúng định dạng. Hãy kiểm tra lại các ô đã nhập." };
    if (/value too long/i.test(raw)) return { message: "Nội dung nhập quá dài. Hãy rút gọn lại." };
    if (/violates check constraint/i.test(raw)) return { message: "Dữ liệu chưa hợp lệ. Hãy kiểm tra lại các ô đã nhập.", detail: raw };
    if (!raw) return { message: "Có lỗi xảy ra. Vui lòng thử lại." };
    // Thông báo do database viết sẵn bằng tiếng Việt: giữ nguyên
    if (/[ạảãàáâậầấẩẫăắằặẳẵéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵđ]/i.test(raw)) return { message: raw };
    return { message: "Có lỗi hệ thống. Vui lòng thử lại; nếu vẫn lỗi, hãy chụp màn hình gửi cho người hỗ trợ.", detail: raw };
  }
  function dbErrorText(error) { return friendlyError(error).message; }
  const pad2 = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const fmtDate = s => { const [y, m, d] = String(s).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };

  // ======================= BẢNG GIÁ =======================
  let priceRules = [], editingPriceId = null;
  const dayRangeText = r => r.max_billable_days
    ? (r.max_billable_days === r.min_billable_days ? `Thuê đúng ${r.min_billable_days} ngày` : `Thuê ${r.min_billable_days}–${r.max_billable_days} ngày`)
    : `Thuê từ ${r.min_billable_days} ngày trở lên`;

  function populatePriceModelOptions() {
    const models = VEHICLE_MODELS;
    const filter = $("#priceModelFilter"), target = $("#priceVehicleModel");
    const filterValue = filter.value, targetValue = target.value;
    const options = models.map(model => `<option value="${moneySafeText(model)}">${moneySafeText(model)}</option>`).join("");
    filter.innerHTML = options;
    target.innerHTML = options;
    filter.value = models.includes(filterValue) ? filterValue : models[0];
    target.value = models.includes(targetValue) ? targetValue : filter.value;
  }

  async function loadPriceRules() {
    if (!db || !currentUser) return;
    const host = $("#priceRuleList");
    host.innerHTML = '<div class="loading-panel">Đang tải bảng giá...</div>';
    const { data, error } = await db.from("price_rules").select("*").order("vehicle_model", { ascending: true, nullsFirst: true }).order("vehicle_type", { ascending: true, nullsFirst: true }).order("min_billable_days");
    if (error) { host.innerHTML = `<div class="error-panel">Không tải được bảng giá: ${moneySafeText(error.message)}</div>`; return; }
    priceRules = data || [];
    populatePriceModelOptions();
    renderPriceRules();
    const typesRes = await db.from("vehicles").select("vehicle_type");
    const types = [...new Set((typesRes.data || []).map(v => (v.vehicle_type || "").trim()).filter(Boolean))];
    $("#vehicleTypeList").innerHTML = types.map(t => `<option value="${moneySafeText(t)}">`).join("");
  }
  function renderPriceRules() {
    const host = $("#priceRuleList");
    const modelFilter = $("#priceModelFilter").value || VEHICLE_MODELS[0];
    const displayedRules = priceRules.filter(r => String(r.vehicle_model || "").trim() === modelFilter);
    if (!displayedRules.length) {
      host.innerHTML = '<div class="empty-panel"><div class="empty-icon">₫</div><b>Chưa có bảng giá</b><p>Khi chưa có bảng giá, bạn phải nhập giá thủ công cho từng xe lúc tạo hợp đồng. Bấm “＋ Thêm giá” để tạo.</p></div>';
      return;
    }
    host.innerHTML = displayedRules.map(r => {
      const dates = (r.effective_from || r.effective_until) ? `Áp dụng ${r.effective_from ? "từ " + fmtDate(r.effective_from) : ""} ${r.effective_until ? "đến " + fmtDate(r.effective_until) : ""}`.replace(/\s+/g, " ").trim() : "Không giới hạn thời gian";
      const scope = r.vehicle_model ? `Dòng xe: ${r.vehicle_model}` : r.vehicle_type ? `Loại xe: ${r.vehicle_type}` : "Mọi loại xe";
      return `<article class="price-card ${r.is_active ? "" : "is-off"}">
        <div class="price-top"><div><b>${moneySafeText(r.name)}</b><small>${moneySafeText(scope)} · ${dayRangeText(r)}</small></div><div class="price-amount">${formatMoney(r.daily_price)}<small>/ngày</small></div></div>
        <div class="price-meta">${dates}${r.notes ? " · " + moneySafeText(r.notes) : ""}</div>
        <div class="price-actions"><span class="status-pill ${r.is_active ? "status-available" : "status-maintenance"}">${r.is_active ? "Đang áp dụng" : "Đã tắt"}</span>
          <button class="icon-act" data-price-edit="${r.id}" title="Chỉnh sửa" aria-label="Chỉnh sửa quy tắc giá">${ICON.edit}</button><button class="icon-act ${r.is_active ? "on" : "off"}" data-price-toggle="${r.id}" title="${r.is_active ? "Đang bật - bấm để tắt" : "Đang tắt - bấm để bật"}" aria-label="${r.is_active ? "Tắt" : "Bật"} quy tắc giá">${ICON.power}</button><button class="icon-act danger" data-price-delete="${r.id}" title="Xóa" aria-label="Xóa quy tắc giá">${ICON.trash}</button></div>
      </article>`;
    }).join("");
  }
  $("#priceModelFilter").addEventListener("change", renderPriceRules);
  function rulesOverlap(a, b) {
    const aModel = (a.vehicle_model || "").trim(), bModel = (b.vehicle_model || "").trim();
    if (aModel || bModel) {
      if (aModel !== bModel) return false;
    } else if ((a.vehicle_type || "").trim() !== (b.vehicle_type || "").trim()) return false;
    const aMax = a.max_billable_days ?? Infinity, bMax = b.max_billable_days ?? Infinity;
    if (!(a.min_billable_days <= bMax && b.min_billable_days <= aMax)) return false;
    const aF = a.effective_from || "0000-01-01", aU = a.effective_until || "9999-12-31";
    const bF = b.effective_from || "0000-01-01", bU = b.effective_until || "9999-12-31";
    return aF <= bU && bF <= aU;
  }
  function openPriceDialog(rule = null) {
    editingPriceId = rule?.id || null;
    const form = $("#priceForm");
    form.elements.vehicle_model.disabled = false;
    form.reset();
    populatePriceModelOptions();
    if (!rule) form.elements.vehicle_model.value = $("#priceModelFilter").value;
    $("#priceDialogTitle").textContent = rule ? "Chỉnh sửa bảng giá" : "Thêm bảng giá";
    $("#priceFormMessage").textContent = "";
    if (rule) {
      for (const k of ["name", "vehicle_model", "min_billable_days", "max_billable_days", "daily_price", "effective_from", "effective_until", "notes"]) form.elements[k].value = rule[k] ?? "";
      form.elements.is_active.checked = !!rule.is_active;
    }
    syncLocalizedDateDisplays(form);
    form.elements.vehicle_model.disabled = !!rule;
    $("#priceDialog").showModal();
  }
  $("#priceForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!db || !currentUser) return;
    const f = event.currentTarget.elements, msg = $("#priceFormMessage");
    const vehicleModel = f.vehicle_model.value.trim();
    if (!VEHICLE_MODELS.includes(vehicleModel)) { msg.textContent = "Vui lòng chọn một trong ba dòng xe."; return; }
    const payload = {
      name: f.name.value.trim(), vehicle_model: vehicleModel, vehicle_type: null,
      min_billable_days: Number(f.min_billable_days.value), max_billable_days: f.max_billable_days.value === "" ? null : Number(f.max_billable_days.value),
      daily_price: Number(f.daily_price.value), effective_from: f.effective_from.value || null, effective_until: f.effective_until.value || null,
      is_active: f.is_active.checked, notes: f.notes.value.trim() || null
    };
    if (!payload.name) { msg.textContent = "Vui lòng nhập tên quy tắc."; return; }
    if (!Number.isInteger(payload.min_billable_days) || payload.min_billable_days < 1) { msg.textContent = "Số ngày bắt đầu phải từ 1 trở lên."; return; }
    if (payload.max_billable_days !== null && (!Number.isInteger(payload.max_billable_days) || payload.max_billable_days < payload.min_billable_days)) { msg.textContent = "Số ngày kết thúc phải lớn hơn hoặc bằng số ngày bắt đầu."; return; }
    if (!Number.isInteger(payload.daily_price) || payload.daily_price < 1000 || payload.daily_price % 1000 !== 0) { msg.textContent = "Giá mỗi ngày phải từ 1.000₫ và theo bội số 1.000₫."; return; }
    if (payload.effective_from && payload.effective_until && payload.effective_until < payload.effective_from) { msg.textContent = "Ngày kết thúc áp dụng phải sau ngày bắt đầu."; return; }
    if (payload.is_active) {
      const clash = priceRules.find(r => r.id !== editingPriceId && r.is_active && rulesOverlap(payload, r));
      if (clash) { msg.textContent = `Bị trùng với quy tắc “${clash.name}” (cùng phạm vi xe, khoảng ngày và thời gian áp dụng). Hãy chỉnh khoảng ngày hoặc tắt quy tắc kia.`; return; }
    }
    const button = $("#savePrice"); button.disabled = true;
    const result = editingPriceId ? await db.from("price_rules").update(payload).eq("id", editingPriceId) : await db.from("price_rules").insert(payload);
    button.disabled = false;
    if (result.error) { msg.textContent = "Không lưu được: " + dbErrorText(result.error); return; }
    $("#priceDialog").close(); toast(editingPriceId ? "Đã cập nhật bảng giá." : "Đã thêm bảng giá."); loadPriceRules();
  });
  $("#priceRuleList").addEventListener("click", async event => {
    const edit = event.target.closest("[data-price-edit]"), tog = event.target.closest("[data-price-toggle]"), del = event.target.closest("[data-price-delete]");
    if (edit) { openPriceDialog(priceRules.find(r => r.id === edit.dataset.priceEdit)); return; }
    if (tog) {
      const rule = priceRules.find(r => r.id === tog.dataset.priceToggle); if (!rule) return;
      if (!(await confirmAction({ title: rule.is_active ? "Tắt quy tắc giá?" : "Bật quy tắc giá?", message: rule.is_active ? `Quy tắc “${rule.name}” sẽ không còn áp dụng cho hợp đồng mới.` : `Quy tắc “${rule.name}” sẽ được áp dụng lại cho hợp đồng mới.`, confirmText: rule.is_active ? "Tắt" : "Bật", danger: rule.is_active }))) return;
      if (!rule.is_active) {
        const clash = priceRules.find(r => r.id !== rule.id && r.is_active && rulesOverlap(rule, r));
        if (clash) { toast(`Không bật được: trùng với “${clash.name}”.`); return; }
      }
      const { error } = await db.from("price_rules").update({ is_active: !rule.is_active }).eq("id", rule.id);
      if (error) toast(dbErrorText(error), "error"); else { toast(rule.is_active ? "Đã tắt quy tắc giá." : "Đã bật quy tắc giá."); loadPriceRules(); }
      return;
    }
    if (del) {
      if (!(await confirmAction({ title: "Xóa quy tắc giá?", message: "Hợp đồng cũ vẫn giữ nguyên giá đã áp dụng. Quy tắc này sẽ bị xóa vĩnh viễn.", confirmText: "Xóa", danger: true }))) return;
      const { error } = await db.from("price_rules").delete().eq("id", del.dataset.priceDelete);
      if (error) toast(/foreign key|violates/i.test(error.message) ? "Quy tắc này đã được dùng trong hợp đồng, hãy bấm Tắt thay vì Xóa." : "Không xóa được: " + dbErrorText(error));
      else { toast("Đã xóa quy tắc giá."); loadPriceRules(); }
    }
  });
  $("#addPriceRule").addEventListener("click", () => openPriceDialog());
  $("#closePriceDialog").addEventListener("click", () => $("#priceDialog").close());
  $("#cancelPrice").addEventListener("click", () => $("#priceDialog").close());

  // ======================= THỐNG KÊ =======================
  const EXPENSE_CATEGORIES = ["Ăn uống", "Phụ kiện xe", "Chi tiêu cá nhân", "Sửa xe", "Tiền điện nước", "Cước pin hàng tháng", "Khác"];
  let statsRangeKey = "month", expenseRangeKey = "month", expenseRecords = [], editingExpenseId = null, statsSeq = 0, expenseSeq = 0;
  function expenseCategoryLabel(value) {
    const category = String(value || "").trim();
    return EXPENSE_CATEGORIES.includes(category) ? category : "Khác";
  }
  function parseDateInput(value) {
    const text = String(value || "").trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const viMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    if (!isoMatch && !viMatch) return "";
    const year = Number(isoMatch ? isoMatch[1] : viMatch[3]);
    const month = Number(isoMatch ? isoMatch[2] : viMatch[2]);
    const day = Number(isoMatch ? isoMatch[3] : viMatch[1]);
    const date = new Date(year, month - 1, day);
    if (year < 1000 || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }
  function localizedDateDisplayValue(value, type) {
    if (!value) return "";
    return type === "date" ? fmtDate(value) : formatContractDateTime(value);
  }
  function localizedDateInputValue(value, type) {
    return type === "date" ? parseDateInput(value) : parseContractDateTime(value);
  }
  function syncLocalizedDateDisplay(picker) {
    const display = picker && picker.dataset.dateDisplay ? document.getElementById(picker.dataset.dateDisplay) : null;
    if (!display) return;
    display.value = localizedDateDisplayValue(picker.value, picker.type);
    picker.classList.toggle("is-empty", !picker.value);
  }
  function syncLocalizedDateDisplays(root) {
    root.querySelectorAll(".localized-date-picker").forEach(syncLocalizedDateDisplay);
  }
  function bindLocalizedDateControls(root) {
    root.querySelectorAll("input[data-date-display-for]").forEach(display => {
      const picker = document.getElementById(display.dataset.dateDisplayFor);
      if (!picker) throw new Error(`Không tìm thấy trường ngày #${display.dataset.dateDisplayFor}.`);
      let syncingFromDisplay = false;
      display.addEventListener("input", () => {
        picker.value = localizedDateInputValue(display.value, picker.type);
        picker.classList.toggle("is-empty", !picker.value);
        syncingFromDisplay = true;
        try { picker.dispatchEvent(new Event("input", { bubbles: true })); }
        finally { syncingFromDisplay = false; }
      });
      display.addEventListener("blur", () => {
        const value = localizedDateInputValue(display.value, picker.type);
        if (value) display.value = localizedDateDisplayValue(value, picker.type);
      });
      const syncFromPicker = () => { if (!syncingFromDisplay) syncLocalizedDateDisplay(picker); };
      picker.addEventListener("input", syncFromPicker);
      picker.addEventListener("change", syncFromPicker);
      syncLocalizedDateDisplay(picker);
    });
  }
  bindLocalizedDateControls(document);
  function dateRangeFor(key, fromSelector, toSelector) {
    const t = new Date(), y = t.getFullYear(), m = t.getMonth();
    if (key === "today") return [ymd(t), ymd(t)];
    if (key === "month") return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))];
    if (key === "lastmonth") return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
    if (key === "year") return [ymd(new Date(y, 0, 1)), ymd(new Date(y, 11, 31))];
    return [parseDateInput($(fromSelector).value), parseDateInput($(toSelector).value)];
  }
  function statsRangeFor(key) { return dateRangeFor(key, "#statsFrom", "#statsTo"); }
  function expenseRangeFor(key) { return dateRangeFor(key, "#expenseFrom", "#expenseTo"); }
  function setDateInputValue(inputSelector, value, pickerSelector) {
    const input = $(inputSelector);
    input.value = input.type === "date" ? value : value ? fmtDate(value) : "";
    input.classList.toggle("is-empty", !input.value);
    syncLocalizedDateDisplay(input);
    if (pickerSelector) {
      const picker = $(pickerSelector);
      picker.value = value;
      picker.classList.toggle("is-empty", !picker.value);
    }
  }
  function initializeRangeFields(fromSelector, toSelector, fromPickerSelector = null, toPickerSelector = null) {
    if ($(fromSelector).value && $(toSelector).value) return;
    const today = new Date();
    setDateInputValue(fromSelector, ymd(new Date(today.getFullYear(), today.getMonth(), 1)), fromPickerSelector);
    setDateInputValue(toSelector, ymd(today), toPickerSelector);
  }
  function bindExpenseDatePicker(inputSelector, pickerSelector) {
    const input = $(inputSelector), picker = $(pickerSelector);
    input.addEventListener("input", () => {
      picker.value = parseDateInput(input.value);
      picker.classList.toggle("is-empty", !picker.value);
    });
    input.addEventListener("blur", () => {
      const value = parseDateInput(input.value);
      if (value) input.value = fmtDate(value);
    });
    picker.addEventListener("change", () => {
      input.value = picker.value ? fmtDate(picker.value) : "";
      picker.classList.toggle("is-empty", !picker.value);
    });
  }
  bindExpenseDatePicker("#expenseFrom", "#expenseFromPicker");
  bindExpenseDatePicker("#expenseTo", "#expenseToPicker");
  function expensePeriodLabel(from, to) {
    if (!from || !to) return "Chọn khoảng ngày";
    return from === to ? fmtDate(from) : `Từ ${fmtDate(from)} đến ${fmtDate(to)}`;
  }
  async function loadStats() {
    if (!db || !currentUser) return;
    const body = $("#statsBody"), seq = ++statsSeq;
    const [from, to] = statsRangeFor(statsRangeKey);
    if (!from || !to || to < from) { body.innerHTML = '<div class="error-panel">Hãy chọn khoảng thời gian hợp lệ (ngày bắt đầu không sau ngày kết thúc).</div>'; return; }
    body.innerHTML = '<div class="loading-panel">Đang tải báo cáo...</div>';
    const rep = await db.rpc("v3_report_summary", { p_from: from, p_to: to });
    if (seq !== statsSeq) return; // người dùng đã đổi khoảng thời gian trong lúc đang tải
    if (rep.error) { body.innerHTML = `<div class="error-panel">Không tải được báo cáo: ${moneySafeText(dbErrorText(rep.error))}</div>`; }
    else renderStats(rep.data, from, to);
  }
  function renderStats(r, from, to) {
    const n = k => Number(r[k] || 0);
    const profit = n("contract_value_signed") - n("expense_total");
    const netCash = n("rental_in") + n("deposit_in") - n("deposit_out") - n("other_out");
    const months = r.monthly || [];
    const maxV = Math.max(1, ...months.map(m => Math.max(Number(m.income), Number(m.expense))));
    const h = v => Number(v) > 0 ? Math.max(3, Math.round(Number(v) / maxV * 84)) : 0;
    const chart = months.length ? `<div class="chart-bars">${months.map(m => `<div class="bar-col"><div class="bar-pair"><div class="bar in" style="height:${h(m.income)}px" title="Thu: ${formatMoney(m.income)}"></div><div class="bar out" style="height:${h(m.expense)}px" title="Chi: ${formatMoney(m.expense)}"></div></div><span>T${Number(m.month.slice(5))}</span></div>`).join("")}</div>
      <div class="chart-legend"><span><i style="background:var(--green)"></i>Thực thu tiền thuê</span><span><i style="background:var(--pink)"></i>Chi phí</span></div>` : "";
    const vehicles = (r.by_vehicle || []).map(v => `<div class="report-row"><div><b>${moneySafeText(v.vehicle_code)}</b><small>${moneySafeText([v.model, v.license_plate].filter(Boolean).join(" · "))} · ${v.rentals} lượt · ${v.days || 0} ngày</small></div><b>${formatMoney(v.value)}</b></div>`).join("");
    $("#statsBody").innerHTML = `
      <p class="report-note">Kỳ báo cáo: <b>${fmtDate(from)}</b> – <b>${fmtDate(to)}</b></p>
      <div class="report-grid">
        <div class="report-card accent"><small>Doanh thu hợp đồng</small><b>${formatMoney(n("contract_value_signed"))}</b><em>${n("contracts_signed")} hợp đồng ký trong kỳ</em></div>
        <div class="report-card ${profit >= 0 ? "good" : "bad"}"><small>Lợi nhuận tạm tính</small><b>${formatMoney(profit)}</b><em>Doanh thu hợp đồng − chi phí</em></div>
        <div class="report-card"><small>Thực thu tiền thuê</small><b>${formatMoney(n("rental_in"))}</b><em>Không tính tiền cọc</em></div>
        <div class="report-card"><small>Chi phí</small><b>${formatMoney(n("expense_total"))}</b><em>${(r.expenses_by_category || []).length} nhóm</em></div>
        <div class="report-card"><small>Cọc đang giữ (hiện tại)</small><b>${formatMoney(n("deposit_held"))}</b><em>Nhận ${formatMoney(n("deposit_in"))} · hoàn ${formatMoney(n("deposit_out"))} trong kỳ</em></div>
        <div class="report-card ${n("receivable_total") > 0 ? "bad" : ""}"><small>Công nợ phải thu (hiện tại)</small><b>${formatMoney(n("receivable_total"))}</b><em>Toàn bộ hợp đồng chưa thu đủ</em></div>
      </div>
      <p class="report-note">Dòng tiền ròng trong kỳ (thu thuê + cọc nhận − cọc hoàn − hoàn khác − chi phí): <b>${formatMoney(netCash - n("expense_total"))}</b>. Doanh thu hợp đồng là giá trị phát sinh theo ngày ký; “thực thu” là tiền đã nhận thật. Xe đã trả được tính theo số ngày thực tế.</p>
      <div class="section-heading"><h2>6 tháng gần nhất</h2></div>${chart}
      <div class="section-heading"><h2>Doanh thu theo xe</h2></div><div class="report-list">${vehicles || '<small class="muted">Chưa có lượt thuê trong kỳ.</small>'}</div>`;
  }
  async function loadExpenses() {
    if (!db || !currentUser) return;
    const seq = ++expenseSeq, [from, to] = expenseRangeFor(expenseRangeKey), host = $("#expenseList");
    if (!from || !to || to < from) {
      expenseRecords = [];
      $("#expenseTotal").textContent = "—";
      $("#expensePeriodSummary").textContent = "Khoảng ngày không hợp lệ";
      $("#expenseCategoryCount").textContent = "—";
      $("#expenseCategoryGroups").innerHTML = "";
      $("#expenseResultCount").textContent = "";
      const message = !from || !to
        ? "Nhập đủ hai ngày theo định dạng dd/mm/yyyy."
        : "Ngày bắt đầu không được sau ngày kết thúc.";
      host.innerHTML = `<div class="error-panel">${message}</div>`;
      return;
    }
    $("#expensePeriodSummary").textContent = expensePeriodLabel(from, to);
    host.innerHTML = '<div class="loading-panel">Đang tải chi phí...</div>';
    const { data, error } = await db.from("expenses")
      .select("id,expense_date,description,amount,category,notes")
      .gte("expense_date", from).lte("expense_date", to)
      .order("expense_date", { ascending: false }).order("created_at", { ascending: false });
    if (seq !== expenseSeq) return;
    expenseRecords = data || [];
    renderExpenses(error, from, to);
  }
  function renderExpenses(error, from, to) {
    const host = $("#expenseList");
    if (error) {
      $("#expenseTotal").textContent = "—";
      $("#expenseCategoryCount").textContent = "—";
      $("#expenseCategoryGroups").innerHTML = "";
      $("#expenseResultCount").textContent = "";
      host.innerHTML = `<div class="error-panel">Không tải được chi phí: ${moneySafeText(dbErrorText(error))}</div>`;
      return;
    }
    const categoryTotals = new Map();
    expenseRecords.forEach(expense => {
      const category = expenseCategoryLabel(expense.category);
      categoryTotals.set(category, (categoryTotals.get(category) || 0) + Number(expense.amount || 0));
    });
    const categories = [...categoryTotals].sort((a, b) => b[1] - a[1]);
    const total = expenseRecords.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
    $("#expenseTotal").textContent = formatMoney(total);
    $("#expensePeriodSummary").textContent = expensePeriodLabel(from, to);
    $("#expenseCategoryCount").textContent = `${categories.length} nhóm`;
    $("#expenseCategoryGroups").innerHTML = categories.map(([category, amount]) =>
      `<div class="expense-category-row"><span>${moneySafeText(category)}</span><b>${formatMoney(amount)}</b></div>`
    ).join("") || '<p class="muted expense-categories-empty">Chưa có chi phí trong khoảng ngày này.</p>';
    $("#expenseResultCount").textContent = `${expenseRecords.length} khoản`;
    host.innerHTML = expenseRecords.map(e => `<div class="expense-row"><div><b>${moneySafeText(e.description)}</b><small>${fmtDate(e.expense_date)} · ${moneySafeText(expenseCategoryLabel(e.category))}${e.notes ? " · " + moneySafeText(e.notes) : ""}</small>
      <div class="price-actions"><button class="icon-act" data-exp-edit="${moneySafeText(e.id)}" title="Chỉnh sửa" aria-label="Chỉnh sửa chi phí">${ICON.edit}</button><button class="icon-act danger" data-exp-delete="${moneySafeText(e.id)}" title="Xóa" aria-label="Xóa chi phí">${ICON.trash}</button></div></div><div class="expense-amount">${formatMoney(e.amount)}</div></div>`).join("")
      || '<div class="empty-panel"><b>Chưa có khoản chi nào</b><p>Thử đổi khoảng ngày hoặc ghi nhận một khoản chi mới.</p></div>';
  }
  function openExpenseDialog(exp = null) {
    editingExpenseId = exp?.id || null;
    const form = $("#expenseForm"); form.reset();
    $("#expenseDialogTitle").textContent = exp ? "Chỉnh sửa chi phí" : "Thêm chi phí";
    $("#expenseFormMessage").textContent = "";
    form.elements.expense_date.value = exp ? String(exp.expense_date).slice(0, 10) : ymd(new Date());
    syncLocalizedDateDisplay(form.elements.expense_date);
    const category = form.elements.category;
    category.querySelectorAll("[data-legacy-category]").forEach(option => option.remove());
    if (exp) {
      form.elements.description.value = exp.description || "";
      form.elements.amount.value = exp.amount ?? "";
      if (exp.category && !EXPENSE_CATEGORIES.includes(exp.category)) {
        const option = document.createElement("option");
        option.value = exp.category;
        option.textContent = `Nhóm đã lưu: ${exp.category}`;
        option.dataset.legacyCategory = "true";
        category.append(option);
      }
      category.value = exp.category || "";
      form.elements.notes.value = exp.notes || "";
    }
    $("#expenseDialog").showModal();
  }
  $("#expenseForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!db || !currentUser) return;
    const f = event.currentTarget.elements, msg = $("#expenseFormMessage");
    const payload = { description: f.description.value.trim(), amount: Number(f.amount.value), expense_date: f.expense_date.value, category: f.category.value.trim() || null, notes: f.notes.value.trim() || null, payment_method: "cash" };
    if (!payload.description) { msg.textContent = "Vui lòng nhập nội dung chi phí."; return; }
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) { msg.textContent = "Số tiền phải lớn hơn 0."; return; }
    if (!payload.expense_date) { msg.textContent = "Vui lòng chọn ngày chi."; return; }
    const keepsSavedCategory = editingExpenseId && expenseRecords.some(expense => String(expense.id) === String(editingExpenseId) && expense.category === payload.category);
    if (!payload.category || (!EXPENSE_CATEGORIES.includes(payload.category) && !keepsSavedCategory)) {
      msg.textContent = "Vui lòng chọn một trong các nhóm chi phí.";
      return;
    }
    const button = $("#saveExpense"); button.disabled = true;
    const result = editingExpenseId ? await db.from("expenses").update(payload).eq("id", editingExpenseId) : await db.from("expenses").insert(payload);
    button.disabled = false;
    if (result.error) { msg.textContent = "Không lưu được: " + dbErrorText(result.error); return; }
    $("#expenseDialog").close(); toast(editingExpenseId ? "Đã cập nhật chi phí." : "Đã thêm chi phí."); loadExpenses();
  });
  $("#expenseList").addEventListener("click", async event => {
    const edit = event.target.closest("[data-exp-edit]"), del = event.target.closest("[data-exp-delete]");
    if (edit) openExpenseDialog(expenseRecords.find(e => String(e.id) === edit.dataset.expEdit));
    if (del) {
      if (!(await confirmAction({ title: "Xóa khoản chi phí?", message: "Khoản chi phí này sẽ bị xóa vĩnh viễn và không tính vào báo cáo nữa.", confirmText: "Xóa", danger: true }))) return;
      const { error } = await db.from("expenses").delete().eq("id", del.dataset.expDelete);
      if (error) toast("Không xóa được: " + dbErrorText(error)); else { toast("Đã xóa chi phí."); loadExpenses(); }
    }
  });
  $("#addExpense").addEventListener("click", () => openExpenseDialog());
  $("#closeExpenseDialog").addEventListener("click", () => $("#expenseDialog").close());
  $("#cancelExpense").addEventListener("click", () => $("#expenseDialog").close());
  $("#statsRange").addEventListener("click", event => {
    const b = event.target.closest("[data-range]"); if (!b) return;
    statsRangeKey = b.dataset.range;
    document.querySelectorAll("#statsRange .filter-chip").forEach(x => x.classList.toggle("active", x === b));
    $("#statsCustom").classList.toggle("hidden", statsRangeKey !== "custom");
    if (statsRangeKey === "custom") initializeRangeFields("#statsFrom", "#statsTo");
    else loadStats();
  });
  $("#statsApply").addEventListener("click", loadStats);
  $("#expenseRange").addEventListener("click", event => {
    const button = event.target.closest("[data-expense-range]"); if (!button) return;
    expenseRangeKey = button.dataset.expenseRange;
    document.querySelectorAll("#expenseRange .filter-chip").forEach(item => item.classList.toggle("active", item === button));
    $("#expenseCustom").classList.toggle("hidden", expenseRangeKey !== "custom");
    if (expenseRangeKey === "custom") initializeRangeFields("#expenseFrom", "#expenseTo", "#expenseFromPicker", "#expenseToPicker");
    else loadExpenses();
  });
  $("#expenseApply").addEventListener("click", loadExpenses);

  // ======================= V3.5: GIÁ TỰ ĐỘNG, ẢNH HỢP ĐỒNG, ẢNH NÉN, GỢI Ý TIỀN =======================
  const MAX_CONTRACT_PHOTOS = 4;
  let contractPriceRules = [], contractPhotos = [], photoSeq = 0;
  const billableDaysOf = (startMs, endMs) => endMs <= startMs ? 0 : Math.max(1, Math.floor((endMs - startMs) / 86400000));

  // Cùng thứ tự ưu tiên với database: dòng xe, loại xe, sau đó giá chung.
  function autoRule(vehicleModel, vehicleType, days, dateStr, rules = contractPriceRules) {
    const live = rules.filter(r => r.is_active && r.min_billable_days <= days && (r.max_billable_days == null || r.max_billable_days >= days)
      && (!r.effective_from || r.effective_from <= dateStr) && (!r.effective_until || r.effective_until >= dateStr));
    const model = (vehicleModel || "").trim();
    const modelRules = model ? live.filter(r => (r.vehicle_model || "").trim() === model) : [];
    if (modelRules.length) return modelRules.length === 1 ? { rule: modelRules[0] } : { conflict: true };
    const t = (vehicleType || "").trim();
    const specific = t ? live.filter(r => !r.vehicle_model && (r.vehicle_type || "").trim() === t) : [];
    if (specific.length) return specific.length === 1 ? { rule: specific[0] } : { conflict: true };
    const generic = live.filter(r => !r.vehicle_model && !r.vehicle_type);
    if (generic.length) return generic.length === 1 ? { rule: generic[0] } : { conflict: true };
    return {};
  }
  function contractTiming() {
    const f = $("#contractForm").elements;
    const s = new Date(f.rental_start_at.value), e = new Date(f.planned_return_at.value);
    const startOk = !Number.isNaN(s.getTime()), ok = startOk && !Number.isNaN(e.getTime()) && e.getTime() > s.getTime();
    return { s, e, ok, days: ok ? billableDaysOf(s.getTime(), e.getTime()) : 0, dateStr: startOk ? ymd(s) : "" };
  }
  function vehicleHint(item, t) {
    if (!t.ok) return { html: "Chọn ngày bắt đầu và hạn trả hợp lệ (hạn trả phải sau ngày bắt đầu).", cls: "warn", amount: null, auto: null };
    const raw = String(item.rate ?? "").trim();
    if (raw !== "") {
      const r = Number(raw);
      if (Number.isFinite(r) && r > 0) return { html: `Giá nhập tay: ${formatMoney(r)}/ngày × ${t.days} ngày = <b>${formatMoney(r * t.days)}</b>`, cls: "ok", amount: r * t.days, auto: null };
      return { html: "Giá nhập tay phải lớn hơn 0.", cls: "warn", amount: null, auto: null };
    }
    const m = autoRule(item.vehicle.model, item.vehicle.vehicle_type, t.days, t.dateStr);
    if (m.conflict) return { html: "Có nhiều bảng giá cùng phù hợp. Hãy sửa ở tab Giá hoặc nhập giá tay.", cls: "warn", amount: null, auto: null };
    if (m.rule) { const r = Number(m.rule.daily_price); return { html: `Theo bảng giá “${moneySafeText(m.rule.name)}”: ${formatMoney(r)}/ngày × ${t.days} ngày = <b>${formatMoney(r * t.days)}</b>`, cls: "ok", amount: r * t.days, auto: r }; }
    return { html: `Chưa có bảng giá cho ${t.days} ngày thuê. Hãy nhập giá tay hoặc thêm bảng giá.`, cls: "warn", amount: null, auto: null };
  }
  function refreshVehicleHints() {
    if (!$("#contractForm")) return;
    const t = contractTiming();
    $("#rentalDaysHint").textContent = t.ok ? `Số ngày tính tiền: ${t.days} ngày (mỗi 24 giờ = 1 ngày, tối thiểu 1 ngày).` : "";
    let total = 0, missing = 0;
    for (const item of selectedContractVehicles.values()) {
      const info = vehicleHint(item, t), id = item.vehicle.id;
      const el = document.querySelector(`[data-hint-for="${id}"]`), input = document.querySelector(`[data-selected-rate="${id}"]`);
      if (el) { el.className = "rate-hint " + (info.cls || ""); el.innerHTML = info.html; }
      if (input) input.placeholder = info.auto ? String(info.auto) : "Theo bảng giá";
      if (info.amount != null) total += info.amount; else missing++;
    }
    const box = $("#contractEstimate");
    if (!selectedContractVehicles.size) { box.classList.add("hidden"); return; }
    box.classList.remove("hidden");
    const form = $("#contractForm").elements;
    const discountValue = Number(form.discount_amount.value || 0), advanceValue = Number(form.advance_received.value || 0);
    const discountValid = Number.isFinite(discountValue) && discountValue >= 0;
    const advanceValid = Number.isFinite(advanceValue) && advanceValue >= 0;
    const payable = discountValid ? Math.max(0, total - discountValue) : null;
    const due = payable != null && advanceValid ? Math.max(0, payable - advanceValue) : null;
    const overDiscount = !missing && discountValid && discountValue > total;
    const overpayment = !missing && payable != null && advanceValid && advanceValue > payable;
    box.innerHTML = `Tạm tính tiền thuê: <b>${formatMoney(total)}</b> cho ${selectedContractVehicles.size} xe${missing ? ` <span class="rate-hint warn">(${missing} xe chưa có giá)</span>` : ""}<br>Giảm giá: <b>${discountValid ? formatMoney(discountValue) : "Không hợp lệ"}</b><br>Tiền thuê sau giảm giá: <b>${payable == null ? "—" : formatMoney(payable)}</b><br>Khách thanh toán trước: <b>${advanceValid ? formatMoney(advanceValue) : "Không hợp lệ"}</b><br>Còn phải thu dự kiến: <b>${due == null ? "—" : formatMoney(due)}</b>${overDiscount ? '<br><span class="rate-hint warn">Giảm giá không được lớn hơn tiền thuê tạm tính.</span>' : ""}${overpayment ? '<br><span class="rate-hint warn">Tiền trả trước không được lớn hơn tiền thuê sau giảm giá.</span>' : ""}`;
  }

  // ---- Nén ảnh trước khi lưu (tối đa 2000px, JPEG) để tiết kiệm dung lượng ----
  async function compressImage(file, maxSide = 2000, quality = 0.85) {
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("decode")); i.src = url; });
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await Promise.race([new Promise(resolve => c.toBlob(resolve, "image/jpeg", quality)), new Promise(resolve => setTimeout(() => resolve(null), 8000))]);
      return blob && blob.size > 0 ? blob : file;
    } catch (_) { return file; }
  }
  const extOf = (file, blob) => blob !== file ? "jpg" : ((file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg");

  async function saveContractPhoto(file, contractId, index = 0) {
    if (!file || !db || !currentUser) return null;
    const blob = await compressImage(file);
    const path = `${currentUser.id}/contracts/${contractId}/${Date.now()}-${index}.${extOf(file, blob)}`;
    const up = await db.storage.from("rubyride-private").upload(path, blob, { upsert: false, contentType: blob.type || file.type || "image/jpeg" });
    if (up.error) throw new Error("Tải ảnh lên thất bại: " + dbErrorText(up.error));
    const row = await db.from("contract_documents").insert({ contract_id: contractId, document_type: "contract_photo", storage_path: path, notes: "Ảnh hợp đồng giấy" });
    if (row.error) { await db.storage.from("rubyride-private").remove([path]); throw new Error("Ảnh đã tải lên nhưng chưa ghi được vào hợp đồng: " + dbErrorText(row.error)); }
    return path;
  }

  // ---- Ảnh hợp đồng trong hộp thoại tạo hợp đồng ----
  function renderContractPhotos() {
    $("#contractPhotoThumbs").innerHTML = contractPhotos.map((p, i) => `
      <figure class="doc-thumb"><a href="${p.url}" target="_blank" rel="noopener"><img src="${p.url}" alt="Ảnh hợp đồng ${i + 1}"></a>
      <button type="button" class="doc-remove" data-cphoto-remove="${p.id}" aria-label="Xóa ảnh ${i + 1}">×</button><figcaption>Ảnh hợp đồng ${i + 1}</figcaption></figure>`).join("");
  }
  function resetContractPhotos() {
    contractPhotos.forEach(p => URL.revokeObjectURL(p.url)); contractPhotos = [];
    ["#contractPhotoCamera", "#contractPhotoGallery"].forEach(s => { const el = $(s); if (el) el.value = ""; });
    renderContractPhotos();
  }
  function addContractPhotos(files) {
    for (const f of files) {
      if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) continue;
      if (contractPhotos.length >= MAX_CONTRACT_PHOTOS) { toast(`Tối đa ${MAX_CONTRACT_PHOTOS} ảnh hợp đồng. Bấm × để xóa bớt.`); break; }
      contractPhotos.push({ id: ++photoSeq, file: f, url: URL.createObjectURL(f) });
    }
    renderContractPhotos();
  }
  ["#contractPhotoCamera", "#contractPhotoGallery"].forEach(sel => $(sel).addEventListener("change", e => {
    const files = [...(e.target.files || [])]; e.target.value = ""; if (files.length) addContractPhotos(files);
  }));
  $("#contractPhotoThumbs").addEventListener("click", e => {
    const b = e.target.closest("[data-cphoto-remove]"); if (!b) return;
    const id = Number(b.dataset.cphotoRemove), p = contractPhotos.find(x => x.id === id);
    if (p) URL.revokeObjectURL(p.url);
    contractPhotos = contractPhotos.filter(x => x.id !== id); renderContractPhotos();
  });

  // ---- Gợi ý số tiền đã định dạng dưới mọi ô tiền (step=1000) ----
  function showMoneyHint(el) {
    if (!el || el.hasAttribute("data-selected-rate")) return;
    let hint = el.parentElement.querySelector(".money-hint");
    if (!hint) { hint = document.createElement("small"); hint.className = "money-hint"; el.insertAdjacentElement("afterend", hint); }
    const v = Number(el.value);
    hint.textContent = el.value !== "" && Number.isFinite(v) && v > 0 ? "= " + formatMoney(v) : "";
  }
  document.addEventListener("input", e => { const el = e.target; if (el.tagName === "INPUT" && el.type === "number" && el.step === "1000") showMoneyHint(el); });

  // ======================= DANH SÁCH HỢP ĐỒNG THEO TRẠNG THÁI =======================
  let contractFilter = "all", contractGroupsCache = [];
  const formatDateFull = value => { if (!value) return "—"; const d = new Date(value); return Number.isNaN(d.getTime()) ? "—" : formatDateTimeParts(d); };
  function groupState(g) {
    const status = (g.contract || {}).status;
    if (status === "completed") return "returned";
    if (status === "cancelled") return "cancelled";
    const dues = g.vehicles.filter(v => v.status === "active" && v.planned_return_at).map(v => new Date(v.planned_return_at).getTime());
    if (dues.some(t => t < Date.now())) return "overdue";
    if (dues.some(t => (t - Date.now()) / 3600000 <= 24)) return "soon";
    return "renting";
  }
  function stateMatches(g, f) { const k = groupState(g); if (f === "all") return true; if (f === "renting") return k === "renting" || k === "soon"; return k === f; }
  function overdueText(due) {
    const ms = Date.now() - new Date(due).getTime(), days = Math.floor(ms / 86400000);
    return days >= 1 ? `${days} ngày` : `${Math.max(1, Math.floor(ms / 3600000))} giờ`;
  }
  function renderRentalCard(group) {
    const contract = group.contract || {}, customer = contract.customer || {}, key = groupState(group);
    const payment = group.payment || null;
    const paymentStatus = payment
      ? (payment.balance > 0
          ? `<span class="due-tag due-late">Chưa thanh toán · ${formatMoney(payment.balance)}</span>`
          : `<span class="due-tag due-normal">Đã thanh toán</span>`)
      : "";
    const dueList = group.vehicles.filter(v => v.status === "active").map(v => v.planned_return_at).filter(Boolean).sort();
    const due = dueList[0] || group.vehicles.map(v => v.planned_return_at).filter(Boolean).sort()[0];
    const names = group.vehicles.map(item => { const v = item.vehicle || {}; return [v.vehicle_code, v.model, v.license_plate].filter(Boolean).join(" · "); }).filter(Boolean);
    let state, line;
    if (key === "returned") { const last = group.vehicles.map(v => v.actual_return_at).filter(Boolean).sort().pop(); state = { label: "Đã trả", cls: "due-normal" }; line = `${group.vehicles.length} xe · Đã trả: <b>${formatDateFull(last)}</b>`; }
    else if (key === "cancelled") { state = { label: "Đã hủy", cls: "due-unknown" }; line = `${group.vehicles.length} xe`; }
    else if (key === "overdue") { state = { label: "Quá hạn " + overdueText(dueList[0] || due), cls: "due-late" }; line = `${group.vehicles.length} xe · Hạn trả: <b>${formatDateTime(due)}</b>`; }
    else { state = dueState(due); line = `${group.vehicles.length} xe · Hạn trả gần nhất: <b>${formatDateTime(due)}</b>`; }
    const phone = customer.phone ? String(customer.phone).replace(/\D/g, "") : "";
    const waPhone = phone.startsWith("0") && phone.length === 10 ? "84" + phone.slice(1)
      : phone.startsWith("84") && phone.length === 11 ? phone
      : phone.length >= 8 && phone.length <= 15 ? phone : "";
    const shouldRemind = (key === "soon" || key === "overdue") && !!waPhone;
    const reminderMessage = `Chào ${customer.full_name || "anh/chị"}, RubyRide xin nhắc lịch trả xe ${names[0] || contract.contract_code || ""} vào ${formatDateFull(due)}. Anh/chị vui lòng liên hệ cửa hàng nếu cần hỗ trợ gia hạn. Nếu đã trả xe, xin vui lòng bỏ qua tin nhắn này. Cảm ơn anh/chị!`;
    const reminderAction = shouldRemind
      ? `<a class="whatsapp-reminder" href="https://wa.me/${waPhone}?text=${encodeURIComponent(reminderMessage)}" target="_blank" rel="noopener noreferrer" aria-label="Soạn tin nhắc hạn trả cho ${moneySafeText(customer.full_name || "khách hàng")} qua WhatsApp">Soạn tin WhatsApp <span aria-hidden="true">↗</span></a>`
      : "";
    const activeVehicles = contract.status === "active" ? group.vehicles.filter(vehicle => vehicle.status === "active") : [];
    const quickActions = activeVehicles.length
      ? `<div class="rental-quick-actions" aria-label="Thao tác nhanh theo xe">${activeVehicles.map(item => {
          const vehicle = item.vehicle || {}, name = vehicle.vehicle_code || "Xe";
          return `<div class="rental-quick-row"><span class="rental-quick-name">${moneySafeText(name)}</span><div class="rental-quick-buttons">
            <button type="button" class="rental-quick-action rental-action-extend" data-rental-extend="${moneySafeText(item.id)}" data-contract-id="${moneySafeText(group.id)}" aria-label="Gia hạn ${moneySafeText(name)}">Gia hạn</button>
            <button type="button" class="rental-quick-action rental-action-return" data-rental-return="${moneySafeText(item.id)}" data-contract-id="${moneySafeText(group.id)}" aria-label="Trả ${moneySafeText(name)}">Trả xe</button>
          </div></div>`;
        }).join("")}</div>`
      : "";
    return `<article class="rental-card">
      <button type="button" class="rental-card-button" data-open-contract="${group.id}">
        <div class="rental-card-top"><div><div class="rental-code">${moneySafeText(contract.contract_code || "Hợp đồng")}</div><div class="rental-customer">${moneySafeText(customer.full_name || "Khách chưa có tên")}</div><small class="rental-phone">${moneySafeText(customer.phone || "")}</small></div><div class="rental-card-status"><span class="due-tag ${state.cls}">${state.label}</span>${paymentStatus}</div></div>
        <div class="rental-vehicle">🛵 ${moneySafeText(names.join(" / ") || "Chưa có thông tin xe")}</div>
        <div class="rental-due"><span>${line}</span><span class="detail-hint">Chi tiết →</span></div>
      </button>${quickActions}${reminderAction}</article>`;
  }
  // ======================= GIA HẠN: ngày trả mới = ngày trả cũ + số ngày =======================
  let extState = { ready: false, oldReturn: null, start: null, rate: 0, touched: false };
  let extensionLoadSeq = 0;
  function updateExtensionPreview() {
    const form = $("#extensionForm"), days = Number(form.elements.additional_days.value);
    const valid = extState.ready && extState.oldReturn && extState.start && Number.isInteger(days) && days >= 1;
    if (!valid) {
      form.elements.new_return_at.value = "";
      $("#extNewReturn").textContent = "—";
      return;
    }
    const newReturn = new Date(extState.oldReturn.getTime() + days * 86400000);
    const totalDays = billableDaysOf(extState.start.getTime(), newReturn.getTime());
    const pricing = autoRule(extState.model, extState.vehicleType, totalDays, ymd(extState.start), extState.priceRules);
    form.elements.new_return_at.value = newReturn.toISOString();
    $("#extNewReturn").textContent = formatDateFull(newReturn);
    if (pricing.conflict) {
      $("#extAmountHint").textContent = `Có nhiều bảng giá phù hợp với tổng ${totalDays} ngày. Hãy nhập thủ công khoản tăng thêm hoặc xử lý bảng giá trùng.`;
      $("#extBalanceHint").textContent = "";
      $("#saveExtension").disabled = !extState.touched;
      return;
    }
    const dailyRate = pricing.rule ? Number(pricing.rule.daily_price) : extState.rate;
    if (!Number.isFinite(dailyRate) || dailyRate <= 0) {
      $("#extAmountHint").textContent = `Chưa có giá phù hợp cho tổng ${totalDays} ngày. Hãy nhập thủ công khoản tăng thêm.`;
      $("#extBalanceHint").textContent = "";
      $("#saveExtension").disabled = !extState.touched;
      return;
    }
    const targetTotal = dailyRate * totalDays;
    const rawAdditionalAmount = targetTotal - extState.currentVehicleTotal;
    const additionalAmount = Math.max(0, rawAdditionalAmount);
    if (!extState.touched) {
      form.elements.additional_amount.value = String(additionalAmount);
      showMoneyHint(form.elements.additional_amount);
    }
    const enteredAmount = Number(form.elements.additional_amount.value || 0);
    const balanceAfterExtension = Math.max(0, extState.contractTotal + enteredAmount - extState.netPaid);
    const pricingSource = pricing.rule ? `Bảng giá “${pricing.rule.name}”` : "giữ đơn giá đã áp dụng";
    const discountNote = rawAdditionalAmount < 0 ? " Giá mới thấp hơn tiền đã ghi nhận trước; hệ thống không tự giảm khoản cũ." : "";
    $("#extAmountHint").textContent = `${pricingSource}: ${formatMoney(dailyRate)}/ngày × ${totalDays} ngày = ${formatMoney(targetTotal)}. Đã ghi nhận cho xe: ${formatMoney(extState.currentVehicleTotal)}.${discountNote}`;
    $("#extBalanceHint").textContent = `Tăng thêm: ${formatMoney(enteredAmount)} · Công nợ hợp đồng sau gia hạn (đã trừ khoản thu): ${formatMoney(balanceAfterExtension)}.`;
    $("#saveExtension").disabled = false;
  }
  async function openExtensionDialog(contractVehicleId, contractId) {
    const requestId = ++extensionLoadSeq;
    const form = $("#extensionForm"); form.reset();
    extState = { ready: false, oldReturn: null, start: null, rate: 0, touched: false };
    form.elements.additional_days.disabled = true;
    form.elements.additional_amount.disabled = true;
    form.elements.additional_days.value = "1";
    form.elements.additional_amount.value = "0";
    $("#extensionContractVehicleId").value = contractVehicleId; $("#extensionContractId").value = contractId;
    $("#extVehicleName").textContent = "Đang tải thông tin xe…";
    $("#extStart").textContent = "—";
    $("#extOldReturn").textContent = "—";
    $("#extAmountHint").textContent = "Đang tính giá theo tổng số ngày thuê…";
    $("#extBalanceHint").textContent = "";
    $("#extensionMessage").textContent = "";
    $("#saveExtension").disabled = true;
    form.querySelector(".money-hint")?.remove();
    $("#extensionDialog").showModal();

    try {
      const [vehicleRes, vehiclesRes, paymentsRes, priceRulesRes, contractRes] = await Promise.all([
        db.from("contract_vehicles").select("id,contract_id,rental_start_at,planned_return_at,daily_rate,line_total,status,vehicle:vehicles(vehicle_code,model,vehicle_type)").eq("id", contractVehicleId).eq("contract_id", contractId).single(),
        db.from("contract_vehicles").select("id,status,line_total").eq("contract_id", contractId),
        db.from("payments").select("direction,amount,payment_type").eq("contract_id", contractId),
        db.from("price_rules").select("id,name,vehicle_model,vehicle_type,min_billable_days,max_billable_days,daily_price,effective_from,effective_until,is_active").eq("is_active", true),
        db.from("contracts").select("discount_amount").eq("id", contractId).single()
      ]);
      const queryError = vehicleRes.error || vehiclesRes.error || paymentsRes.error || priceRulesRes.error || contractRes.error;
      if (queryError) throw queryError;
      const contractVehicles = vehiclesRes.data || [];
      if (!vehicleRes.data || vehicleRes.data.status !== "active" || !contractVehicles.length) throw new Error("Xe không còn trong lượt thuê đang hoạt động.");
      const contractVehicleIds = contractVehicles.map(vehicle => vehicle.id);
      const extensionsRes = await db.from("extensions").select("contract_vehicle_id,additional_amount").in("contract_vehicle_id", contractVehicleIds);
      if (extensionsRes.error) throw extensionsRes.error;
      if (requestId !== extensionLoadSeq || !$("#extensionDialog").open) return;

      const extensionTotals = new Map();
      (extensionsRes.data || []).forEach(extension => extensionTotals.set(extension.contract_vehicle_id, (extensionTotals.get(extension.contract_vehicle_id) || 0) + Number(extension.additional_amount || 0)));
      const vehicle = vehicleRes.data, vehicleInfo = vehicle.vehicle || {};
      const startDate = new Date(vehicle.rental_start_at), oldReturn = new Date(vehicle.planned_return_at);
      if (Number.isNaN(startDate.getTime()) || Number.isNaN(oldReturn.getTime())) throw new Error("Ngày thuê hoặc hạn trả hiện tại không hợp lệ.");
      const currentVehicleTotal = Number(vehicle.line_total || 0) + (extensionTotals.get(vehicle.id) || 0);
      const rentalSubtotal = contractVehicles.reduce((sum, item) => sum + Number(item.line_total || 0), 0);
      const extensionTotal = contractVehicles.reduce((sum, item) => sum + (item.status === "returned" ? 0 : (extensionTotals.get(item.id) || 0)), 0);
      const paymentsForContract = paymentsRes.data || [];
      const customerRefund = paymentsForContract.filter(payment => payment.direction === "out" && payment.payment_type === "refund").reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
      const contractTotal = Math.max(0, Math.max(0, rentalSubtotal - Number(contractRes.data.discount_amount || 0)) + extensionTotal - customerRefund);
      const netPaid = paymentsForContract.reduce((sum, payment) => {
        if (payment.direction === "in") return sum + Number(payment.amount || 0);
        if (payment.payment_type === "deposit") return sum - Number(payment.amount || 0);
        return sum;
      }, 0);
      extState = {
        ready: true, oldReturn, start: startDate, rate: Number(vehicle.daily_rate) || 0, touched: false,
        model: vehicleInfo.model || "", vehicleType: vehicleInfo.vehicle_type || "",
        currentVehicleTotal, contractTotal, netPaid, priceRules: priceRulesRes.data || []
      };
      $("#extVehicleName").textContent = vehicleInfo.vehicle_code || "Xe";
      $("#extStart").textContent = formatDateFull(vehicle.rental_start_at);
      $("#extOldReturn").textContent = formatDateFull(vehicle.planned_return_at);
      form.elements.additional_days.disabled = false;
      form.elements.additional_amount.disabled = false;
      updateExtensionPreview();
    } catch (error) {
      if (requestId !== extensionLoadSeq || !$("#extensionDialog").open) return;
      $("#extensionMessage").textContent = "Không thể tính giá gia hạn: " + (error?.message ? dbErrorText(error) : String(error));
      $("#extAmountHint").textContent = "";
      $("#saveExtension").disabled = true;
    }
  }
  $("#extensionForm").elements.additional_days.addEventListener("input", updateExtensionPreview);
  $("#extensionForm").elements.additional_amount.addEventListener("input", () => { extState.touched = true; updateExtensionPreview(); });
  $("#extensionForm").addEventListener("submit", async event => {
    event.preventDefault(); const form = event.currentTarget, msg = $("#extensionMessage");
    const contractVehicleId = form.elements.contract_vehicle_id.value, contractId = form.elements.contract_id.value;
    const days = Number(form.elements.additional_days.value), amount = Number(form.elements.additional_amount.value || 0);
    if (!extState.ready) { msg.textContent = "Chưa tải đủ dữ liệu để tính giá gia hạn."; return; }
    if (!Number.isInteger(days) || days < 1) { msg.textContent = "Số ngày gia hạn phải là số nguyên từ 1 trở lên."; return; }
    if (!Number.isFinite(amount) || amount < 0) { msg.textContent = "Số tiền gia hạn không hợp lệ."; return; }
    const newDate = new Date(extState.oldReturn.getTime() + days * 86400000);
    if (Number.isNaN(newDate.getTime())) { msg.textContent = "Ngày trả mới không hợp lệ."; return; }
    const button = $("#saveExtension"); button.disabled = true;
    const { error } = await db.rpc("v3_extend_contract_vehicle", { p_contract_vehicle_id: contractVehicleId, p_new_return_at: newDate.toISOString(), p_additional_days: days, p_additional_amount: amount });
    button.disabled = false;
    if (error) { msg.textContent = "Không gia hạn được: " + dbErrorText(error); return; }
    $("#extensionDialog").close(); toast(`Đã gia hạn. Ngày trả mới: ${formatDateFull(newDate)}`);
    await openContractDetail(contractId, false); await loadActiveRentals("#contractList"); await loadActiveRentals("#homeActiveRentals");
  });

  // ======================= V3.6 =======================
  // ---- Khóa cuộn nền khi mở hộp thoại (tránh popup bị xê dịch khi lướt trên điện thoại) ----
  let modalLocks = 0, modalScrollY = 0;
  function unlockModal() {
    modalLocks = Math.max(0, modalLocks - 1);
    if (modalLocks === 0) { document.body.classList.remove("modal-open"); document.body.style.top = ""; try { window.scrollTo(0, modalScrollY); } catch (_) {} }
  }
  if (window.HTMLDialogElement) {
    const nativeShowModal = window.HTMLDialogElement.prototype.showModal;
    window.HTMLDialogElement.prototype.showModal = function () {
      if (!this.open) {
        if (modalLocks === 0) { modalScrollY = window.scrollY || 0; document.body.style.top = `-${modalScrollY}px`; document.body.classList.add("modal-open"); }
        modalLocks++; this.addEventListener("close", unlockModal, { once: true });
      }
      this._dirty = false;
      const shown = nativeShowModal.call(this);
      setTimeout(() => { try { syncDateEmpties(this); } catch (_) {} }, 0);
      return shown;
    };
  }

  // ---- Nút quay lại + lịch sử trang (nút Back của điện thoại cũng hoạt động) ----
  function updateBackButton() {}
  try { history.replaceState({ screen: "home", depth: 0 }, ""); } catch (_) {}
  window.addEventListener("popstate", event => {
    const open = [...document.querySelectorAll("dialog[open]")];
    if (open.length) { // Back khi đang mở popup: chỉ đóng popup, giữ nguyên trang hiện tại
      open.forEach(d => d.close());
      try { history.pushState({ screen: currentScreen, depth: navDepth }, ""); } catch (_) {}
      return;
    }
    const st = event.state;
    navDepth = (st && st.depth) || 0;
    go((st && st.screen) || "home", null, true);
  });

  // ---- Ngày thuê ⇄ Hạn trả ⇄ Tổng số ngày (tạo hợp đồng) ----
  let lastDateEdit = "days";
  function formatContractDateTime(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value || ""));
    return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : "";
  }
  function parseContractDateTime(value) {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/.exec(String(value || "").trim());
    if (!match) return "";
    const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    const hour = Number(match[4]), minute = Number(match[5]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (year < 1000 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59) return "";
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }
  function syncReturnFromDays() {
    const f = $("#contractForm").elements, s = new Date(f.rental_start_at.value), days = Number(f.total_days.value);
    if (!Number.isNaN(s.getTime()) && Number.isInteger(days) && days >= 1) {
      f.planned_return_at.value = localDateTimeValue(new Date(s.getTime() + days * 86400000));
      $("#plannedReturnAtDisplay").value = formatContractDateTime(f.planned_return_at.value);
    }
    refreshVehicleHints();
  }
  function syncDaysFromReturn() {
    const f = $("#contractForm").elements, s = new Date(f.rental_start_at.value), e = new Date(f.planned_return_at.value);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e.getTime() > s.getTime()) f.total_days.value = String(billableDaysOf(s.getTime(), e.getTime()));
    refreshVehicleHints();
  }
  $("#rentalStartAt").addEventListener("input", () => {
    $("#rentalStartAtDisplay").value = formatContractDateTime($("#rentalStartAt").value);
    if (lastDateEdit === "return") syncDaysFromReturn(); else syncReturnFromDays();
  });
  $("#plannedReturnAt").addEventListener("input", () => {
    $("#plannedReturnAtDisplay").value = formatContractDateTime($("#plannedReturnAt").value);
    lastDateEdit = "return"; syncDaysFromReturn();
  });
  $("#rentalStartAtDisplay").addEventListener("input", () => {
    const value = parseContractDateTime($("#rentalStartAtDisplay").value);
    $("#rentalStartAt").value = value;
    if (!value) { refreshVehicleHints(); return; }
    if (lastDateEdit === "return") syncDaysFromReturn(); else syncReturnFromDays();
  });
  $("#plannedReturnAtDisplay").addEventListener("input", () => {
    const value = parseContractDateTime($("#plannedReturnAtDisplay").value);
    $("#plannedReturnAt").value = value;
    if (!value) { refreshVehicleHints(); return; }
    lastDateEdit = "return"; syncDaysFromReturn();
  });
  $("#rentalStartAtDisplay").addEventListener("blur", () => {
    const value = parseContractDateTime($("#rentalStartAtDisplay").value);
    if (value) $("#rentalStartAtDisplay").value = formatContractDateTime(value);
  });
  $("#plannedReturnAtDisplay").addEventListener("blur", () => {
    const value = parseContractDateTime($("#plannedReturnAtDisplay").value);
    if (value) $("#plannedReturnAtDisplay").value = formatContractDateTime(value);
  });
  $("#totalDays").addEventListener("input", () => { lastDateEdit = "days"; syncReturnFromDays(); });
  $("#contractForm").elements.discount_amount.addEventListener("input", refreshVehicleHints);
  $("#contractForm").elements.advance_received.addEventListener("input", refreshVehicleHints);

  // ---- Tìm kiếm + sắp xếp theo hoạt động mới nhất ----
  const shortDate = v => { if (!v) return ""; const d = new Date(v); return Number.isNaN(d.getTime()) ? "" : `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`; };
  function groupHaystack(g) {
    if (g._hay) return g._hay;
    const c = g.contract || {}, cu = c.customer || {};
    const stateWords = { renting: "dang thue", soon: "dang thue sap het han", overdue: "dang thue qua han", returned: "da tra hoan tat", cancelled: "da huy" }[groupState(g)] || "";
    const parts = [c.contract_code, c.notes, cu.full_name, cu.phone, cu.document_number, cu.nationality, cu.address, stateWords, shortDate(c.signed_at)];
    for (const v of g.vehicles) parts.push((v.vehicle || {}).vehicle_code, (v.vehicle || {}).model, (v.vehicle || {}).license_plate, v.notes, shortDate(v.rental_start_at), shortDate(v.planned_return_at), shortDate(v.actual_return_at));
    const text = parts.filter(Boolean).join(" | ");
    g._hay = fold(text) + " " + String(cu.phone || "").replace(/\D/g, "") + " " + String(cu.document_number || "").replace(/\s/g, "").toUpperCase();
    return g._hay;
  }
  function dateFilterMatch(g, { from, to, basis }) {
    if (!from && !to) return true;
    let lo = from || to, hi = to || from;
    if (lo > hi) [lo, hi] = [hi, lo];
    return g.vehicles.some(v => { const val = basis === "due" ? v.planned_return_at : v.rental_start_at; if (!val) return false; const d = ymd(new Date(val)); return d >= lo && d <= hi; });
  }
  function groupMatches(g, { q = "", from = "", to = "", basis = "start" } = {}) {
    const tokens = fold(q).split(/\s+/).filter(Boolean);
    if (tokens.length) { const hay = groupHaystack(g); if (!tokens.every(t => hay.includes(t))) return false; }
    return dateFilterMatch(g, { from, to, basis });
  }
  function activityMs(g) {
    const t = x => { const n = x ? new Date(x).getTime() : 0; return Number.isNaN(n) ? 0 : n; };
    const c = g.contract || {}; let m = Math.max(t(c.created_at), t(c.updated_at));
    g.vehicles.forEach(v => { m = Math.max(m, t(v.updated_at), t(v.actual_return_at)); });
    return m;
  }
  const sortByActivity = list => [...list].sort((a, b) => activityMs(b) - activityMs(a));

  // ---- Trang chủ: tìm kiếm hợp đồng đang thuê ----
  let homeGroupsCache = [];
  function renderDueReminderPanel() {
    const panel = $("#dueReminderPanel");
    if (!panel) return;
    const now = Date.now(), limit = now + 24 * 3600000;
    let overdue = 0, dueSoon = 0;
    for (const group of homeGroupsCache) {
      for (const vehicle of group.vehicles) {
        if (vehicle.status !== "active" || !vehicle.planned_return_at) continue;
        const due = new Date(vehicle.planned_return_at).getTime();
        if (!Number.isFinite(due)) continue;
        if (due < now) overdue++;
        else if (due <= limit) dueSoon++;
      }
    }
    if (!overdue && !dueSoon) {
      panel.classList.add("hidden");
      panel.replaceChildren();
      return;
    }
    const summary = [
      overdue ? `${overdue} xe quá hạn` : "",
      dueSoon ? `${dueSoon} xe đến hạn trong 24 giờ` : ""
    ].filter(Boolean).join(" · ");
    panel.innerHTML = `<div><b>Cần theo dõi lịch trả</b><span>${summary}</span></div><button type="button" class="reminder-open-calendar" id="dueReminderOpenCalendar">Mở lịch trả <span aria-hidden="true">→</span></button>`;
    panel.classList.remove("hidden");
    $("#dueReminderOpenCalendar").addEventListener("click", () => go("calendar"));
  }
  function renderHomeList() {
    const host = $("#homeActiveRentals"); if (!host) return;
    renderDueReminderPanel();
    const q = $("#homeSearch").value, from = $("#homeDateFrom").value, to = $("#homeDateTo").value, basis = $("#homeDateBasis").value;
    $("#homeSearchClear").classList.toggle("hidden", !q);
    const filtering = !!(q.trim() || from || to);
    const list = sortByActivity(homeGroupsCache.filter(g => groupMatches(g, { q, from, to, basis })));
    const dateRange = from && to ? `${fmtDate(from)} – ${fmtDate(to)}` : (from || to ? fmtDate(from || to) : "");
    $("#homeDateFilterSummary").textContent = dateRange
      ? `${basis === "due" ? "Ngày dự kiến trả" : "Ngày bắt đầu thuê"} · ${dateRange}`
      : "Chưa lọc theo ngày";
    $("#homeSearchInfo").textContent = filtering ? `Tìm thấy ${list.length}/${homeGroupsCache.length} hợp đồng đang thuê.` : `${list.length} hợp đồng đang hoạt động.`;
    if (!homeGroupsCache.length) { host.innerHTML = '<div class="empty-panel home-empty"><div class="empty-icon">📄</div><b>Chưa có lượt thuê đang hoạt động</b><p>Khi tạo hợp đồng và giao xe cho khách, thông tin sẽ tự xuất hiện tại đây.</p></div>'; return; }
    host.innerHTML = list.length ? list.map(renderRentalCard).join("") : '<div class="empty-panel home-empty"><div class="empty-icon">🔍</div><b>Không tìm thấy hợp đồng phù hợp</b><p>Thử đổi từ khóa hoặc khoảng ngày.</p></div>';
  }
  ["#homeSearch", "#homeDateFrom", "#homeDateTo"].forEach(s => $(s).addEventListener("input", renderHomeList));
  $("#homeDateBasis").addEventListener("change", renderHomeList);
  $("#homeSearchClear").addEventListener("click", () => { $("#homeSearch").value = ""; renderHomeList(); $("#homeSearch").focus(); });
  $("#homeSearchReset").addEventListener("click", () => { $("#homeSearch").value = ""; $("#homeDateFrom").value = ""; $("#homeDateTo").value = ""; syncLocalizedDateDisplay($("#homeDateFrom")); syncLocalizedDateDisplay($("#homeDateTo")); $("#homeDateBasis").value = "start"; $("#homeDateFilter").open = false; renderHomeList(); });

  window.setInterval(() => {
    if (homeGroupsCache.length) renderDueReminderPanel();
    if (currentScreen === "contracts") renderContractList();
    if (currentScreen === "calendar") renderCalendarList();
    if (currentScreen === "home") renderHomeList();
  }, 60000);

  // ---- Trang Lịch trả: gom hợp đồng theo hạn trả thực tế ----
  let calendarGroupsCache = [], calendarFilter = "all";
  function calendarMatches(vehicle) {
    if (vehicle.status !== "active" || !vehicle.planned_return_at) return false;
    const due = new Date(vehicle.planned_return_at).getTime();
    if (!Number.isFinite(due)) return false;
    const now = Date.now();
    if (calendarFilter === "overdue") return due < now;
    if (calendarFilter === "today") return due >= now && ymd(new Date(due)) === ymd(new Date());
    if (calendarFilter === "week") return due >= now && due <= now + 7 * 86400000;
    return true;
  }
  function renderCalendarList() {
    const host = $("#calendarList");
    if (!host) return;
    const entries = calendarGroupsCache.flatMap(group => group.vehicles
      .filter(calendarMatches)
      .map(vehicle => ({ group, vehicle, due: new Date(vehicle.planned_return_at).getTime() })))
      .sort((a, b) => a.due - b.due);
    if (!entries.length) {
      const msg = calendarFilter === "overdue" ? ["Không có hợp đồng quá hạn", "Chưa có xe nào cần trả gấp."]
        : calendarFilter === "today" ? ["Hôm nay không có xe đến hạn", "Bạn có thể tiếp tục theo dõi các lịch khác."]
        : calendarFilter === "week" ? ["Không có xe đến hạn trong 7 ngày tới", "Lịch trả sẽ tự cập nhật khi hợp đồng mới được tạo."]
        : ["Chưa có lịch trả xe", "Tạo hợp đồng để xe xuất hiện trong lịch trả."];
      host.innerHTML = `<div class="empty-panel home-empty"><div class="empty-icon">▦</div><b>${msg[0]}</b><p>${msg[1]}</p></div>`;
      return;
    }
    host.innerHTML = entries.map(({ group, vehicle }) => renderRentalCard({ ...group, vehicles: [vehicle] })).join("");
  }
  $("#calendarFilters").addEventListener("click", event => {
    const button = event.target.closest("[data-calendar-filter]");
    if (!button) return;
    calendarFilter = button.dataset.calendarFilter;
    $("#calendarFilters").querySelectorAll("[data-calendar-filter]").forEach(b => b.classList.toggle("active", b === button));
    renderCalendarList();
  });
  $("#calendarCreateContract").addEventListener("click", openContractDialog);
  $("#quickCreateContract").addEventListener("click", openContractDialog);

  // ---- Trang Hợp đồng: tìm kiếm + dropdown trạng thái ----
  const CONTRACT_STATE_LABEL = { all: "Tất cả", renting: "Đang thuê", soon: "Sắp hết hạn", overdue: "Quá hạn", returned: "Đã trả" };
  function renderContractList() {
    const host = $("#contractList"); if (!host) return;
    const q = $("#contractSearch").value;
    $("#contractSearchClear").classList.toggle("hidden", !q);
    $("#contractStatusSelect").value = contractFilter;
    const list = sortByActivity(contractGroupsCache.filter(g => stateMatches(g, contractFilter) && groupMatches(g, { q })));
    $("#contractSummary").innerHTML = `<b>${CONTRACT_STATE_LABEL[contractFilter]}</b> (${list.length})${q.trim() ? ` · tìm “${moneySafeText(q.trim())}”` : ""}`;
    const empty = q.trim() ? ["🔍", "Không tìm thấy hợp đồng", "Thử đổi từ khóa hoặc trạng thái khác."] : { renting: ["📄", "Không có hợp đồng đang thuê", "Các hợp đồng còn trong hạn sẽ hiện ở đây."], soon: ["⏰", "Không có hợp đồng sắp hết hạn", "Hợp đồng đến hạn trong 24 giờ tới sẽ hiện ở đây."], overdue: ["✅", "Không có hợp đồng quá hạn", "Tuyệt vời, chưa có khách nào trả trễ."], returned: ["📦", "Chưa có hợp đồng đã trả", "Hợp đồng sẽ chuyển sang đây khi khách trả hết xe."], all: ["📄", "Chưa có hợp đồng", "Bấm “＋ Tạo hợp đồng” để bắt đầu."] }[contractFilter];
    host.innerHTML = list.length ? list.map(renderRentalCard).join("") : `<div class="empty-panel home-empty"><div class="empty-icon">${empty[0]}</div><b>${empty[1]}</b><p>${empty[2]}</p></div>`;
  }
  $("#contractStatusSelect").addEventListener("change", e => { contractFilter = e.target.value; renderContractList(); });
  $("#contractSearch").addEventListener("input", renderContractList);
  $("#contractSearchClear").addEventListener("click", () => { $("#contractSearch").value = ""; renderContractList(); $("#contractSearch").focus(); });

  // ======================= SỬA HỢP ĐỒNG =======================
  let editCtx = null;
  function openEditContract(contract, customer, vehs, contractId) {
    editCtx = { contractId, customerId: customer.id || null, currentDiscount: Number(contract.discount_amount || 0), legacyDepositRequired: Number(contract.deposit_required || 0), vehicles: vehs.filter(v => v.status !== "cancelled") };
    const esc = moneySafeText, dt = v => v ? localDateTimeValue(new Date(v)) : "";
    const docOpt = (val, label) => `<option value="${val}" ${customer.document_type === val ? "selected" : ""}>${label}</option>`;
    $("#editContractTitle").textContent = "Sửa " + (contract.contract_code || "hợp đồng");
    $("#editContractMessage").textContent = "";
    $("#editContractBody").innerHTML = `
      <h3 class="form-sub">Khách hàng</h3>
      <label>Họ và tên<input name="c_full_name" required value="${esc(customer.full_name || "")}"></label>
      <div class="form-row"><label>Số điện thoại<input name="c_phone" type="tel" inputmode="tel" value="${esc(customer.phone || "")}"></label><label>Loại giấy tờ<select name="c_doc_type"><option value="">—</option>${docOpt("cccd", "CCCD")}${docOpt("passport", "Passport")}${docOpt("other", "Khác")}</select></label></div>
      <div class="form-row"><label>Số giấy tờ<input name="c_doc_number" value="${esc(customer.document_number || "")}"></label><label>Quốc tịch<input name="c_nationality" value="${esc(customer.nationality || "")}"></label></div>
      <label>Địa chỉ<input name="c_address" value="${esc(customer.address || "")}"></label>
      <h3 class="form-sub">Hợp đồng</h3>
      <label>Giảm giá (₫)<input name="discount_amount" type="number" min="0" step="1000" value="${Number(contract.discount_amount || 0)}"><small class="field-help">Trừ vào tiền thuê ban đầu; không áp dụng cho phí gia hạn.</small></label>
      ${Number(contract.deposit_required || 0) > 0 ? `<label>Tiền cọc yêu cầu (hợp đồng cũ, ₫)<input name="deposit_required" type="number" min="0" step="1000" value="${Number(contract.deposit_required)}"><small class="field-help">Hợp đồng cũ giữ nguyên dữ liệu cọc; khoản này tách biệt với giảm giá.</small></label>` : ""}
      <label>Ghi chú<textarea name="notes" rows="3">${esc(contract.notes || "")}</textarea></label>
      <h3 class="form-sub">Xe và thời gian thuê</h3>
      ${editCtx.vehicles.map(v => { const car = v.vehicle || {}; return `<div class="edit-vehicle-card"><b>${esc(car.vehicle_code || "Xe")}${car.license_plate ? " · " + esc(car.license_plate) : ""} <small>(${v.status === "active" ? "đang thuê" : "đã trả"})</small></b>
        <label>Ngày bắt đầu thuê<span class="localized-date-control"><input type="text" id="startDisplay_${v.id}" data-date-display-for="startPicker_${v.id}" class="localized-date-display" placeholder="dd/mm/yyyy HH:mm" autocomplete="off" maxlength="16" required><span class="expense-date-icon" aria-hidden="true">▦</span><input name="start_${v.id}" id="startPicker_${v.id}" data-date-display="startDisplay_${v.id}" class="localized-date-picker" type="datetime-local" value="${dt(v.rental_start_at)}"></span></label>
        ${v.status === "active" ? `<label>Hạn trả dự kiến<span class="localized-date-control"><input type="text" id="returnDisplay_${v.id}" data-date-display-for="returnPicker_${v.id}" class="localized-date-display" placeholder="dd/mm/yyyy HH:mm" autocomplete="off" maxlength="16" required><span class="expense-date-icon" aria-hidden="true">▦</span><input name="ret_${v.id}" id="returnPicker_${v.id}" data-date-display="returnDisplay_${v.id}" class="localized-date-picker" type="datetime-local" value="${dt(v.planned_return_at)}"></span></label>` : `<small class="muted">Đã trả: ${formatDateFull(v.actual_return_at)}</small>`}
        <label>Giá thuê mỗi ngày (₫)<input name="rate_${v.id}" type="number" min="0" step="1000" value="${Number(v.daily_rate || 0)}" required></label></div>`; }).join("")}
      <small class="field-help">Sửa ngày hoặc giá sẽ tính lại số ngày và thành tiền của xe đó.</small>`;
    bindLocalizedDateControls($("#editContractBody"));
    $("#editContractDialog").showModal();
  }
  $("#closeEditContract").addEventListener("click", () => $("#editContractDialog").close());
  $("#cancelEditContract").addEventListener("click", () => $("#editContractDialog").close());
  $("#editContractForm").addEventListener("submit", async event => {
    event.preventDefault(); if (!editCtx || !db) return;
    const f = event.currentTarget.elements, msg = $("#editContractMessage"); msg.textContent = "";
    const name = f.c_full_name.value.trim(), discount = Number(f.discount_amount.value || 0);
    const legacyDeposit = f.deposit_required ? Number(f.deposit_required.value || 0) : editCtx.legacyDepositRequired;
    if (!name) { msg.textContent = "Họ tên khách không được để trống."; return; }
    if (!Number.isFinite(discount) || discount < 0) { msg.textContent = "Giảm giá không hợp lệ."; return; }
    if (!Number.isFinite(legacyDeposit) || legacyDeposit < 0) { msg.textContent = "Tiền cọc yêu cầu của hợp đồng cũ không hợp lệ."; return; }
    const currentRentalSubtotal = editCtx.vehicles.reduce((sum, vehicle) => sum + Number(vehicle.line_total || 0), 0);
    if (discount > currentRentalSubtotal && discount > editCtx.currentDiscount) { msg.textContent = "Giảm giá không được lớn hơn tiền thuê hiện tại."; return; }
    const button = $("#saveEditContract"); button.disabled = true;
    try {
      if (editCtx.customerId) {
        const r = await db.from("customers").update({ full_name: name, phone: f.c_phone.value.trim() || null, document_type: f.c_doc_type.value || null, document_number: f.c_doc_number.value.trim() || null, nationality: f.c_nationality.value.trim() || null, address: f.c_address.value.trim() || null }).eq("id", editCtx.customerId);
        if (r.error) throw new Error("Không lưu được thông tin khách: " + dbErrorText(r.error));
      }
      const r2 = await db.from("contracts").update({ discount_amount: discount, deposit_required: legacyDeposit, notes: f.notes.value.trim() || null }).eq("id", editCtx.contractId);
      if (r2.error) throw new Error("Không lưu được hợp đồng: " + dbErrorText(r2.error));
      for (const v of editCtx.vehicles) {
        const s = f["start_" + v.id], r = f["ret_" + v.id], rate = f["rate_" + v.id];
        if (!((s && s.value !== s.defaultValue) || (r && r.value !== r.defaultValue) || (rate && rate.value !== rate.defaultValue))) continue;
        const start = new Date(s.value), ret = r ? new Date(r.value) : new Date(v.planned_return_at), rateNum = Number(rate.value);
        if (Number.isNaN(start.getTime())) throw new Error("Ngày bắt đầu thuê không hợp lệ.");
        if (start.getTime() > Date.now() + 5 * 60000) throw new Error("Ngày bắt đầu thuê không được ở tương lai.");
        if (r && (Number.isNaN(ret.getTime()) || ret.getTime() <= start.getTime())) throw new Error("Hạn trả phải sau ngày bắt đầu thuê.");
        if (!Number.isFinite(rateNum) || rateNum <= 0) throw new Error("Giá thuê mỗi ngày phải lớn hơn 0.");
        const res = await db.rpc("v3_update_contract_vehicle_terms", { p_contract_vehicle_id: v.id, p_rental_start_at: start.toISOString(), p_planned_return_at: ret.toISOString(), p_daily_rate: rateNum });
        if (res.error) throw new Error(dbErrorText(res.error));
      }
      $("#editContractDialog").close(); toast("Đã lưu thay đổi hợp đồng.");
      await openContractDetail(editCtx.contractId, false); await loadActiveRentals("#contractList"); await loadActiveRentals("#homeActiveRentals");
    } catch (err) { msg.textContent = err.message || "Không lưu được."; }
    finally { button.disabled = false; }
  });

  // ======================= ĐỔI XE =======================
  async function openSwapDialog(cvId, contractId, code, currentVehicleId) {
    await loadVehicles();
    const free = vehicles.filter(v => v.status === "available" && v.id !== currentVehicleId);
    const form = $("#swapForm"); form.reset();
    form.elements.contract_vehicle_id.value = cvId; form.elements.contract_id.value = contractId;
    $("#swapCurrent").textContent = code || "Xe";
    $("#swapNewVehicle").innerHTML = free.length ? '<option value="">-- Chọn xe mới --</option>' + free.map(v => `<option value="${v.id}">${moneySafeText(v.vehicle_code)}${v.model ? " · " + moneySafeText(v.model) : ""}${v.license_plate ? " · " + moneySafeText(v.license_plate) : ""}</option>`).join("") : '<option value="">Không có xe đang rảnh</option>';
    $("#swapMessage").textContent = free.length ? "" : "Hiện không có xe nào đang rảnh để đổi.";
    $("#swapDialog").showModal();
  }
  $("#closeSwapDialog").addEventListener("click", () => $("#swapDialog").close());
  $("#cancelSwap").addEventListener("click", () => $("#swapDialog").close());
  $("#swapForm").addEventListener("submit", async event => {
    event.preventDefault(); const f = event.currentTarget.elements, msg = $("#swapMessage");
    if (!f.new_vehicle_id.value) { msg.textContent = "Hãy chọn xe mới."; return; }
    const broken = f.reason.value === "broken";
    const reason = [broken ? "Xe hư/bảo trì" : "Khách muốn đổi xe", f.note.value.trim()].filter(Boolean).join(" - ");
    const button = $("#saveSwap"); button.disabled = true;
    const { error } = await db.rpc("v3_swap_contract_vehicle", { p_contract_vehicle_id: f.contract_vehicle_id.value, p_new_vehicle_id: f.new_vehicle_id.value, p_old_vehicle_status: broken ? "maintenance" : "available", p_reason: reason });
    button.disabled = false;
    if (error) { msg.textContent = "Không đổi được xe: " + dbErrorText(error); return; }
    $("#swapDialog").close(); toast("Đã đổi xe.");
    const contractId = f.contract_id.value;
    await openContractDetail(contractId, false); await loadVehicles(); await loadDashboard(); await loadActiveRentals("#contractList"); await loadActiveRentals("#homeActiveRentals");
  });

  // ======================= V3.7: kiểm tra dữ liệu, lỗi tiếng Việt, xác nhận =======================
  const lcFirst = t => (t && t.length > 1 && t[1] === t[1].toUpperCase() && t[1] !== t[1].toLowerCase()) ? t : (t || "").charAt(0).toLocaleLowerCase("vi") + (t || "").slice(1);
  function fieldLabel(el) {
    const lab = el.closest("label"); let t = "";
    if (lab) lab.childNodes.forEach(n => { if (n.nodeType === 3) t += n.textContent; });
    t = t.replace(/\*/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
    return t || el.getAttribute("aria-label") || el.name || "Trường này";
  }
  const errorHost = el => el.closest(".selected-contract-vehicle") || el.closest("label") || el;
  function clearFormErrors(root) {
    root.querySelectorAll(".field-error").forEach(x => x.remove());
    root.querySelectorAll(".has-error").forEach(x => x.classList.remove("has-error"));
  }
  function showFieldError(el, msg) {
    const host = errorHost(el); host.classList.add("has-error");
    let small = host === el ? null : host.querySelector(":scope > .field-error");
    if (!small) {
      small = document.createElement("small"); small.className = "field-error"; small.setAttribute("role", "alert");
      if (host === el) el.insertAdjacentElement("afterend", small); else host.appendChild(small);
    }
    small.textContent = msg;
  }
  // Bỏ lỗi của ô khi người dùng bắt đầu sửa ô đó
  const clearOwnError = e => { const el = e.target; if (!el || !el.closest) return; const host = errorHost(el); if (host.classList && host.classList.contains("has-error") && host !== el) { host.classList.remove("has-error"); const s = host.querySelector(":scope > .field-error"); if (s) s.remove(); } };
  document.addEventListener("input", clearOwnError); document.addEventListener("change", clearOwnError);

  const EXTRA_VALIDATORS = {
    contractForm(form) {
      const f = form.elements, errs = [];
      if (customerMode === "none" || (customerMode === "existing" && !$("#customerId").value)) errs.push({ el: $("#customerSearch"), msg: "Hãy tìm và chọn khách hàng có sẵn, hoặc bấm “＋ Thêm khách hàng mới”." });
      const s = new Date(f.rental_start_at.value), t = contractTiming();
      if (!f.rental_start_at.value && $("#rentalStartAtDisplay").value.trim()) errs.push({ el: $("#rentalStartAtDisplay"), msg: "Ngày bắt đầu không hợp lệ. Dùng định dạng dd/mm/yyyy hh:mm." });
      if (!f.planned_return_at.value && $("#plannedReturnAtDisplay").value.trim()) errs.push({ el: $("#plannedReturnAtDisplay"), msg: "Hạn trả không hợp lệ. Dùng định dạng dd/mm/yyyy hh:mm." });
      if (f.rental_start_at.value && !Number.isNaN(s.getTime()) && s.getTime() > Date.now() + 5 * 60000) errs.push({ el: $("#rentalStartAtDisplay"), msg: "Ngày bắt đầu thuê không được ở tương lai." });
      else if (f.rental_start_at.value && f.planned_return_at.value && !t.ok) errs.push({ el: $("#plannedReturnAtDisplay"), msg: "Hạn trả phải sau ngày bắt đầu thuê." });
      if (!selectedContractVehicles.size) errs.push({ el: $("#contractVehiclePicker"), msg: "Hãy chọn ít nhất một xe để giao khách." });
      for (const item of selectedContractVehicles.values()) {
        const input = document.querySelector(`[data-selected-rate="${item.vehicle.id}"]`); if (!input) continue;
        const raw = String(item.rate ?? "").trim();
        if (raw !== "") { if (!(Number(raw) > 0)) errs.push({ el: input, msg: `Giá thuê/ngày của xe ${item.vehicle.vehicle_code} phải lớn hơn 0.` }); }
        else if (t.ok) { const m = autoRule(item.vehicle.model, item.vehicle.vehicle_type, t.days, t.dateStr); if (!m.rule) errs.push({ el: input, msg: m.conflict ? `Xe ${item.vehicle.vehicle_code}: có nhiều bảng giá trùng nhau, hãy nhập giá thủ công.` : `Xe ${item.vehicle.vehicle_code} chưa có bảng giá cho ${t.days} ngày thuê. Hãy nhập giá thủ công.` }); }
      }
      return errs;
    },
    priceForm(form) {
      const f = form.elements, errs = [];
      const min = Number(f.min_billable_days.value), max = f.max_billable_days.value === "" ? null : Number(f.max_billable_days.value), price = Number(f.daily_price.value);
      if (f.min_billable_days.value !== "" && (!Number.isInteger(min) || min < 1)) errs.push({ el: f.min_billable_days, msg: "Số ngày bắt đầu phải là số nguyên từ 1 trở lên." });
      if (max !== null && (!Number.isInteger(max) || max < min)) errs.push({ el: f.max_billable_days, msg: "Số ngày kết thúc phải lớn hơn hoặc bằng số ngày bắt đầu." });
      if (f.daily_price.value !== "" && (!Number.isInteger(price) || price < 1000 || price % 1000 !== 0)) errs.push({ el: f.daily_price, msg: "Giá mỗi ngày phải từ 1.000₫ và theo bội số 1.000₫." });
      if (f.effective_from.value && f.effective_until.value && f.effective_until.value < f.effective_from.value) errs.push({ el: f.effective_until, msg: "Ngày kết thúc áp dụng phải sau ngày bắt đầu áp dụng." });
      if (!errs.length && f.is_active.checked) {
        const vehicleModel = f.vehicle_model.value.trim();
        const cand = { vehicle_model: vehicleModel, vehicle_type: null, min_billable_days: min, max_billable_days: max, effective_from: f.effective_from.value || null, effective_until: f.effective_until.value || null };
        const clash = priceRules.find(r => r.id !== editingPriceId && r.is_active && rulesOverlap(cand, r));
        if (clash) errs.push({ el: f.min_billable_days, msg: `Bị trùng với quy tắc “${clash.name}” (cùng phạm vi xe, khoảng ngày và thời gian áp dụng). Hãy chỉnh khoảng ngày hoặc tắt quy tắc kia.` });
      }
      return errs;
    },
    expenseForm(form) { const a = form.elements.amount; return a.value !== "" && !(Number(a.value) > 0) ? [{ el: a, msg: "Số tiền phải lớn hơn 0." }] : []; },
    addPaymentForm(form) { const a = form.elements.amount; return a.value !== "" && !(Number(a.value) > 0) ? [{ el: a, msg: "Số tiền phải lớn hơn 0." }] : []; },
    editContractForm(form) {
      const errs = [];
      for (const el of form.elements) {
        if (!el.name) continue;
        if (el.name.startsWith("start_") && el.value) {
          const s = new Date(el.value);
          if (s.getTime() > Date.now() + 5 * 60000) errs.push({ el, msg: "Ngày bắt đầu thuê không được ở tương lai." });
          const r = form.elements["ret_" + el.name.slice(6)];
          if (r && r.value && new Date(r.value) <= s) errs.push({ el: r, msg: "Hạn trả phải sau ngày bắt đầu thuê." });
        }
        if (el.name.startsWith("rate_") && el.value !== "" && !(Number(el.value) > 0)) errs.push({ el, msg: "Giá thuê mỗi ngày phải lớn hơn 0." });
      }
      return errs;
    }
  };

  function validateForm(form) {
    clearFormErrors(form);
    const errs = [];
    for (const el of form.elements) {
      if ((!el.name && !el.id) || el.disabled || ["hidden", "file", "button", "submit", "reset", "checkbox", "radio"].includes(el.type) || el.closest(".hidden")) continue;
      const label = fieldLabel(el), v = String(el.value ?? "").trim();
      const pick = el.tagName === "SELECT" || /date|time/.test(el.type);
      if (el.required && v === "") { errs.push({ el, msg: `${pick ? "Vui lòng chọn" : "Vui lòng nhập"} ${lcFirst(label)}.` }); continue; }
      if (v !== "" && el.type === "number") {
        const n = Number(v), min = el.min !== "" ? Number(el.min) : null, max = el.max !== "" ? Number(el.max) : null;
        let msg = "";
        if (!Number.isFinite(n)) msg = `${label} phải là một số.`;
        else if (min !== null && max !== null && (n < min || n > max)) msg = `${label} phải từ ${min} đến ${max}.`;
        else if (min !== null && n < min) msg = min === 0 ? `${label} không được âm.` : `${label} phải từ ${min} trở lên.`;
        else if (max !== null && n > max) msg = `${label} tối đa là ${max}.`;
        else if (el.step === "1" && !Number.isInteger(n)) msg = `${label} phải là số nguyên.`;
        if (msg) errs.push({ el, msg });
      }
    }
    form.querySelectorAll("input[data-date-display-for]").forEach(display => {
      const picker = document.getElementById(display.dataset.dateDisplayFor);
      if (display.value.trim() && picker && !picker.value) errs.push({ el: display, msg: "Ngày không hợp lệ. Dùng định dạng dd/mm/yyyy, kèm HH:mm nếu có giờ." });
    });
    const extra = EXTRA_VALIDATORS[form.id];
    if (extra) for (const e of extra(form)) if (!errs.some(x => x.el === e.el)) errs.push(e);
    errs.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
    errs.forEach(e => showFieldError(e.el, e.msg));
    if (errs.length) {
      const first = errs[0].el;
      try { first.scrollIntoView({ block: "center", behavior: "smooth" }); first.focus({ preventScroll: true }); } catch (_) {}
      return false;
    }
    return true;
  }
  // Chạy kiểm tra TRƯỚC mọi trình xử lý submit khác của biểu mẫu
  document.addEventListener("submit", e => {
    const form = e.target; if (!form || form.tagName !== "FORM") return;
    if (!validateForm(form)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // Lỗi từ server hiện ngay dưới đúng ô (nếu biết), còn lại hiện ở cuối popup
  function showServerError(form, err, msgEl, opts) {
    const fe = friendlyError(err, opts);
    if (fe.field && form.elements[fe.field] && !form.elements[fe.field].disabled) { showFieldError(form.elements[fe.field], fe.message); try { form.elements[fe.field].scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) {} }
    else if (msgEl) msgEl.textContent = fe.message;
    else toast(fe.message, "error");
    return fe;
  }
  function reportContractError(form, err) {
    const msg = friendlyError(err).message || "Có lỗi xảy ra khi tạo hợp đồng.";
    if (/^Xe\b|Xe này|bảng giá|hợp đồng thuê chưa trả/i.test(msg)) { showFieldError($("#contractVehiclePicker"), msg); try { $("#contractVehiclePicker").scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) {} }
    else $("#contractFormMessage").textContent = msg;
  }

  // ---- Dấu * đỏ cho trường bắt buộc ----
  function markRequired(root) {
    root.querySelectorAll("label").forEach(l => {
      if (l.classList.contains("required-label")) return;
      const inp = l.querySelector("input[required],select[required],textarea[required]");
      if (!inp) return;
      l.classList.add("required-label");
      const title = document.createElement("span");
      title.className = "field-title";
      const titleNodes = [];
      for (const node of [...l.childNodes]) {
        if (node === inp) break;
        if (node.nodeType === Node.TEXT_NODE) titleNodes.push(node);
      }
      title.textContent = titleNodes.map(n => n.textContent).join(" ").replace(/\s+/g, " ").trim();
      titleNodes.forEach(n => n.remove());
      let span = l.querySelector(":scope > .req");
      if (!span) {
        span = document.createElement("span");
        span.className = "req";
        span.setAttribute("aria-hidden", "true");
        span.textContent = "*";
      }
      inp.before(title);
      title.append(span);
    });
  }
  // ---- Ô ngày: chữ gợi ý khi còn trống ----
  function syncDateEmpties(root) {
    root.querySelectorAll("input[type=date],input[type=datetime-local]").forEach(i => {
      if (!i.dataset.ph) i.dataset.ph = i.type === "date" ? "Chọn ngày" : "Chọn ngày giờ";
      i.classList.toggle("is-empty", !i.value);
    });
  }
  const toggleEmptyDate = e => { const t = e.target; if (t && t.matches && t.matches("input[type=date],input[type=datetime-local]")) t.classList.toggle("is-empty", !t.value); };
  document.addEventListener("input", toggleEmptyDate, true); document.addEventListener("change", toggleEmptyDate, true);

  // ---- Hộp thoại xác nhận dùng chung ----
  function confirmAction({ title = "Xác nhận", message = "", confirmText = "Đồng ý", cancelText = "Hủy", danger = false } = {}) {
    return new Promise(resolve => {
      const dlg = $("#confirmDialog"), ok = $("#confirmOk"), cancel = $("#confirmCancel");
      $("#confirmTitle").textContent = title; $("#confirmMessage").textContent = message;
      ok.textContent = confirmText; cancel.textContent = cancelText; ok.className = danger ? "primary danger" : "primary";
      const finish = v => { ok.onclick = cancel.onclick = null; dlg.oncancel = null; if (dlg.open) dlg.close(); resolve(v); };
      ok.onclick = () => finish(true); cancel.onclick = () => finish(false);
      dlg.oncancel = e => { e.preventDefault(); finish(false); };
      dlg.showModal();
    });
  }
  const askCloseWithoutSave = () => confirmAction({ title: "Đóng mà không lưu?", message: "Thông tin bạn vừa nhập sẽ bị mất. Bạn có chắc chắn muốn đóng không?", confirmText: "Đóng, không lưu", cancelText: "Tiếp tục nhập", danger: true });
  function guardDialogs() {
    document.querySelectorAll("dialog.app-dialog").forEach(dlg => {
      if (dlg.id === "confirmDialog" || dlg.dataset.guard) return; dlg.dataset.guard = "1";
      const mark = () => { dlg._dirty = true; };
      dlg.addEventListener("input", mark); dlg.addEventListener("change", mark);
      dlg.addEventListener("click", async e => {
        const b = e.target.closest(".dialog-x, button[id^='cancel']");
        if (!b || !dlg.contains(b) || !dlg._dirty) return;
        e.stopImmediatePropagation(); e.preventDefault();
        if (await askCloseWithoutSave()) { dlg._dirty = false; dlg.close(); }
      }, true);
      dlg.addEventListener("cancel", async e => {
        if (!dlg._dirty) return; e.preventDefault();
        if (await askCloseWithoutSave()) { dlg._dirty = false; dlg.close(); }
      });
    });
  }
  // Tiêu đề + nút × cố định phía trên, nội dung cuộn riêng, nút hành động cố định phía dưới
  function wrapDialogBodies() {
    document.querySelectorAll("dialog.app-dialog > form").forEach(form => {
      if (form.dataset.wrapped) return;
      const head = form.querySelector(":scope > .dialog-heading"); if (!head) return;
      const actions = form.querySelector(":scope > .dialog-actions");
      const body = document.createElement("div"); body.className = "dialog-body";
      [...form.children].forEach(ch => { if (ch !== head && ch !== actions) body.appendChild(ch); });
      head.after(body); form.dataset.wrapped = "1";
    });
  }
  let uiQueued = false;
  function refreshUi() { uiQueued = false; document.querySelectorAll("form").forEach(f => { f.noValidate = true; }); markRequired(document.body); syncDateEmpties(document.body); }
  wrapDialogBodies(); guardDialogs(); refreshUi();
  new MutationObserver(() => { if (!uiQueued) { uiQueued = true; requestAnimationFrame(refreshUi); } }).observe(document.body, { childList: true, subtree: true });

  // ---- Trang chi tiết: nút quay lại ở đầu và cuối trang ----
  document.querySelectorAll(".detail-back-button").forEach(button => {
    button.addEventListener("click", () => { if (navDepth > 0) history.back(); else go("contracts", null, true); });
  });

  connectAndRestore();
})();
