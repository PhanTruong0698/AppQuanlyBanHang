// Phiếu khách: mỗi khách có một mẫu riêng và một phiếu cho từng tuần.
// Dữ liệu nằm trong state.customers và state.sheets (xem app.js).

const sheetDom = {
  select: document.querySelector("#customerSelect"),
  name: document.querySelector("#customerName"),
  add: document.querySelector("#addCustomer"),
  message: document.querySelector("#sheetMessage"),
  body: document.querySelector("#sheetBody"),
  status: document.querySelector("#sheetStatus"),
  itemSelect: document.querySelector("#sheetItemSelect"),
  table: document.querySelector("#sheetTable"),
  deductions: document.querySelector("#deductionList"),
  addDeduction: document.querySelector("#addDeduction"),
  totals: document.querySelector("#sheetTotals"),
  save: document.querySelector("#saveSheet"),
  saveTemplate: document.querySelector("#saveTemplate"),
  share: document.querySelector("#shareSheet"),
  remove: document.querySelector("#deleteCustomer")
};

let selectedCustomerId = "";
// Phiếu đang sửa dở, giữ theo khách + tuần để đổi qua lại không mất.
const sheetDrafts = new Map();

function getCustomer() {
  return state.customers.find((customer) => customer.id === selectedCustomerId);
}

function findSheet(customerId, weekStart) {
  return state.sheets.find((sheet) => sheet.customerId === customerId && sheet.weekStart === weekStart);
}

function copyData(source) {
  return JSON.parse(JSON.stringify({
    items: source.items || [],
    qty: source.qty || {},
    deductions: source.deductions || []
  }));
}

function draftKey() {
  return `${selectedCustomerId}|${state.activeWeekStart}`;
}

// Ưu tiên: bản đang sửa dở, phiếu đã lưu của tuần, rồi tới mẫu (giá lấy theo danh mục hiện tại).
function getDraft() {
  if (!sheetDrafts.has(draftKey())) {
    const saved = findSheet(selectedCustomerId, state.activeWeekStart);
    const data = copyData(saved || getCustomer());
    if (!saved) {
      data.items.forEach((line) => {
        const item = state.items.find((entry) => entry.id === line.itemId);
        if (item) {
          line.name = item.name;
          line.price = item.price;
        }
      });
    }
    return data;
  }
  return sheetDrafts.get(draftKey());
}

function keepDraft(draft) {
  sheetDrafts.set(draftKey(), draft);
  sheetDom.status.textContent = "Có thay đổi chưa lưu.";
  setMessage(sheetDom.message, "");
}

function getQuantity(draft, itemId, day) {
  const quantity = Number(draft.qty[itemId]?.[day]);
  return quantity > 0 ? quantity : 0;
}

function summarizeSheet(draft) {
  const lines = draft.items.map((line) => {
    const quantity = roundMoney(DAYS.reduce((sum, day) => sum + getQuantity(draft, line.itemId, day), 0));
    return { ...line, quantity, total: roundMoney(quantity * line.price) };
  });
  const goods = roundMoney(lines.reduce((sum, line) => sum + line.total, 0));
  const deductions = draft.deductions
    .map((entry) => ({
      name: String(entry.name || "").trim(),
      quantity: Number(entry.quantity) || 0,
      total: roundMoney((Number(entry.quantity) || 0) * (Number(entry.price) || 0))
    }))
    .filter((entry) => entry.total > 0);
  const deducted = roundMoney(deductions.reduce((sum, entry) => sum + entry.total, 0));
  return { lines, goods, deductions, deducted, remaining: roundMoney(goods - deducted) };
}

function formatThousands(value) {
  return `${formatMoney(value)}k`;
}

function buildSheetText(customer, draft) {
  const summary = summarizeSheet(draft);
  const text = [
    customer.name,
    `Tuần: ${formatDate(state.activeWeekStart)} - ${formatDate(getWeekEnd(state.activeWeekStart))}`,
    ""
  ];

  DAYS.forEach((day) => {
    const parts = draft.items
      .filter((line) => getQuantity(draft, line.itemId, day))
      .map((line) => `${formatMoney(getQuantity(draft, line.itemId, day))} ${line.name}`);
    if (parts.length) {
      text.push(`${day === "Chủ nhật" ? "CN" : day}: ${parts.join(", ")}`);
    }
  });

  const counts = summary.lines.filter((line) => line.quantity).map((line) => `${formatMoney(line.quantity)} ${line.name}`);
  text.push("", `Tổng: ${counts.join(", ")}`, `= ${formatThousands(summary.goods)}`);

  if (summary.deductions.length) {
    text.push("");
    summary.deductions.forEach((entry) => {
      text.push(`${formatMoney(entry.quantity)} ${entry.name}: ${formatThousands(entry.total)}`);
    });
    text.push("", `Tổng tiền: ${formatMoney(summary.goods)} - ${formatMoney(summary.deducted)} = ${formatThousands(summary.remaining)}`);
  } else {
    text.push("", `Tổng tiền: ${formatThousands(summary.remaining)}`);
  }

  return text.join("\n");
}

function createNumberInput(value, onInput, label) {
  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.step = "any";
  input.inputMode = "decimal";
  input.value = value ?? "";
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

function renderSheetTotals(draft) {
  const summary = summarizeSheet(draft);
  const text = summary.lines.map((line) => `${line.name}: ${formatMoney(line.quantity)} × ${formatMoney(line.price)} = ${formatMoney(line.total)}`);
  text.push(`Tiền hàng: ${formatThousands(summary.goods)}`);
  if (summary.deducted) {
    text.push(`Khấu trừ: ${formatThousands(summary.deducted)}`);
  }
  text.push(`Còn lại: ${formatThousands(summary.remaining)}`);
  sheetDom.totals.textContent = text.join("\n");
}

function renderSheetTable(draft) {
  sheetDom.table.replaceChildren();
  if (!draft.items.length) {
    return;
  }

  const header = sheetDom.table.insertRow();
  header.append(document.createElement("th"));
  draft.items.forEach((line) => {
    const cell = document.createElement("th");
    cell.textContent = line.name;
    const remove = createSmallButton("✕", () => {
      draft.items = draft.items.filter((entry) => entry !== line);
      delete draft.qty[line.itemId];
      keepDraft(draft);
      renderSheetContent(draft);
    }, "danger");
    remove.setAttribute("aria-label", `Bỏ ${line.name} khỏi phiếu`);
    cell.append(document.createElement("br"), remove);
    header.append(cell);
  });

  DAYS.forEach((day) => {
    const row = sheetDom.table.insertRow();
    const title = document.createElement("th");
    title.textContent = day === "Chủ nhật" ? "CN" : day;
    row.append(title);
    draft.items.forEach((line) => {
      row.insertCell().append(createNumberInput(draft.qty[line.itemId]?.[day], (value) => {
        draft.qty[line.itemId] = { ...draft.qty[line.itemId], [day]: value };
        keepDraft(draft);
        renderSheetTotals(draft);
      }, `${line.name} ${day}`));
    });
  });
}

function renderDeductions(draft) {
  sheetDom.deductions.replaceChildren();
  draft.deductions.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "deduction-row";

    const name = document.createElement("input");
    name.value = entry.name || "";
    name.placeholder = "Tên, ví dụ: bánh thuẫn";
    name.setAttribute("aria-label", "Tên khoản trừ");
    name.addEventListener("input", () => {
      entry.name = name.value;
      keepDraft(draft);
    });

    const update = (field) => (value) => {
      entry[field] = value;
      keepDraft(draft);
      renderSheetTotals(draft);
    };
    const quantity = createNumberInput(entry.quantity, update("quantity"), "Số lượng khoản trừ");
    quantity.placeholder = "SL";
    const price = createNumberInput(entry.price, update("price"), "Đơn giá khoản trừ");
    price.placeholder = "Giá";

    row.append(name, quantity, price, createSmallButton("Xóa", () => {
      draft.deductions = draft.deductions.filter((other) => other !== entry);
      keepDraft(draft);
      renderSheetContent(draft);
    }, "danger"));
    sheetDom.deductions.append(row);
  });
}

function renderItemChoices(draft) {
  const used = new Set(draft.items.map((line) => line.itemId));
  const available = state.items.filter((item) => !used.has(item.id));
  const placeholder = new Option(available.length ? "Chọn món..." : "Không còn món để thêm", "");
  sheetDom.itemSelect.replaceChildren(placeholder, ...available.map((item) => new Option(`${item.name} - ${formatMoney(item.price)}`, item.id)));
}

function renderSheetContent(draft) {
  renderItemChoices(draft);
  renderSheetTable(draft);
  renderDeductions(draft);
  renderSheetTotals(draft);
}

function renderSheet() {
  if (!getCustomer()) {
    selectedCustomerId = state.customers[0]?.id || "";
  }

  sheetDom.select.replaceChildren(...state.customers.map((customer) => new Option(customer.name, customer.id)));
  sheetDom.select.value = selectedCustomerId;
  sheetDom.select.disabled = !state.customers.length;
  sheetDom.body.hidden = !selectedCustomerId;

  if (!selectedCustomerId) {
    return;
  }

  let status = "Đang hiện theo mẫu, chưa lưu phiếu cho tuần này.";
  if (sheetDrafts.has(draftKey())) {
    status = "Có thay đổi chưa lưu.";
  } else if (findSheet(selectedCustomerId, state.activeWeekStart)) {
    status = "Phiếu tuần này đã lưu.";
  }
  if (state.activeWeekStart !== todayWeekStart) {
    status = `Đang xem tuần cũ, khi lưu sẽ ghi vào tuần này. ${status}`;
  }
  sheetDom.status.textContent = status;
  renderSheetContent(getDraft());
}

function addCustomer() {
  const name = sheetDom.name.value.trim();
  if (!name) {
    setMessage(sheetDom.message, "Vui lòng nhập tên khách.", "error");
    return;
  }
  if (state.customers.some((customer) => customer.name.toLowerCase() === name.toLowerCase())) {
    setMessage(sheetDom.message, "Tên khách đã tồn tại.", "error");
    return;
  }

  const customer = { id: createId("customer"), name, items: [], qty: {}, deductions: [] };
  state.customers.push(customer);
  selectedCustomerId = customer.id;
  sheetDom.name.value = "";
  save();
  renderSheet();
  setMessage(sheetDom.message, "Đã thêm khách. Chọn món, điền số lượng rồi bấm Lưu làm mẫu.", "ok");
}

function hasInvalidNumber() {
  return [...sheetDom.body.querySelectorAll('input[type="number"]')]
    .some((input) => input.validity.badInput || Number(input.value) < 0);
}

function saveSheet() {
  if (hasInvalidNumber()) {
    setMessage(sheetDom.message, "Có ô số lượng hoặc đơn giá không hợp lệ.", "error");
    return;
  }

  const draft = getDraft();
  const viewedKey = draftKey();
  const viewedWeek = state.activeWeekStart;
  todayWeekStart = getWeekStart(new Date());
  const current = findSheet(selectedCustomerId, todayWeekStart);
  if (current && viewedWeek !== todayWeekStart && !confirm("Tuần này đã có phiếu của khách này. Ghi đè?")) {
    return;
  }

  const sheet = { customerId: selectedCustomerId, weekStart: todayWeekStart, ...copyData(draft) };
  state.sheets = state.sheets.filter((entry) => entry !== current).concat(sheet);
  sheetDrafts.delete(viewedKey);
  sheetDrafts.delete(`${selectedCustomerId}|${todayWeekStart}`);
  goToCurrentWeek();
  save();
  renderAll();
  setMessage(sheetDom.message, `Đã lưu phiếu vào ${describeCurrentWeek()}.`, "ok");
}

function saveTemplate() {
  if (hasInvalidNumber()) {
    setMessage(sheetDom.message, "Có ô số lượng hoặc đơn giá không hợp lệ.", "error");
    return;
  }

  Object.assign(getCustomer(), copyData(getDraft()));
  save();
  setMessage(sheetDom.message, "Đã lưu làm mẫu cho các tuần sau. Phiếu tuần này lưu bằng nút riêng.", "ok");
}

function shareSheet() {
  const draft = getDraft();
  if (!summarizeSheet(draft).goods) {
    setMessage(sheetDom.message, "Phiếu chưa có số lượng để gửi.", "error");
    return;
  }
  sendText(buildSheetText(getCustomer(), draft), sheetDom.message);
}

function deleteCustomer() {
  const customer = getCustomer();
  if (!confirm(`Xóa khách "${customer.name}" cùng mẫu và phiếu mọi tuần?`)) {
    return;
  }

  state.customers = state.customers.filter((entry) => entry !== customer);
  state.sheets = state.sheets.filter((sheet) => sheet.customerId !== customer.id);
  selectedCustomerId = "";
  save();
  renderSheet();
  setMessage(sheetDom.message, "Đã xóa khách.", "ok");
}

sheetDom.add.addEventListener("click", addCustomer);
sheetDom.select.addEventListener("change", () => {
  selectedCustomerId = sheetDom.select.value;
  setMessage(sheetDom.message, "");
  renderSheet();
});
sheetDom.itemSelect.addEventListener("change", () => {
  const item = state.items.find((entry) => entry.id === sheetDom.itemSelect.value);
  if (!item) {
    return;
  }
  const draft = getDraft();
  draft.items.push({ itemId: item.id, name: item.name, price: item.price });
  keepDraft(draft);
  renderSheetContent(draft);
});
sheetDom.addDeduction.addEventListener("click", () => {
  const draft = getDraft();
  draft.deductions.push({ name: "", quantity: "", price: "" });
  keepDraft(draft);
  renderSheetContent(draft);
});
sheetDom.save.addEventListener("click", saveSheet);
sheetDom.saveTemplate.addEventListener("click", saveTemplate);
sheetDom.share.addEventListener("click", shareSheet);
sheetDom.remove.addEventListener("click", deleteCustomer);
document.addEventListener("customersreplaced", () => sheetDrafts.clear());

renderSheet();
