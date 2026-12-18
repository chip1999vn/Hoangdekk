# Báo cáo công việc — Đế Vương Chi Lộ

**Ngày lập:** 18/12/2026
**Dự án:** `/mnt/sdcard/Download/QuarkDownloads/hoangde`
**Phạm vi báo cáo:** đợt nâng cấp chất lượng gần nhất (kiến trúc, lưu trữ, a11y, hiệu năng)

---

## 1. Tóm tắt điều hành

Đợt này tập trung vào **độ bền của dữ liệu người chơi** và **chất lượng khung giao diện**, không thêm nội dung gameplay mới. Ba việc có tác động thực tế lớn nhất:

| # | Vấn đề | Trạng thái |
|---|--------|-----------|
| 1 | Hệ "3 mốc autosave" thực chất chỉ giữ **một tháng** duy nhất | ✅ Đã sửa |
| 2 | `ModalShell` cướp focus ô nhập liệu sau mỗi lần render | ✅ Đã sửa |
| 3 | Esc đóng cả modal bắt buộc (kết thúc tháng, kế vị) | ✅ Đã sửa |

Ngoài ra: chọn bản lưu ngay ở màn tiêu đề, đọc được bản lưu v1 cũ, thông báo lỗi lưu đúng nguyên nhân, tách bundle (537 kB → **310 kB**).

---

## 2. Lỗi đã sửa (chi tiết kỹ thuật)

### 2.1. Autosave xoay vòng ghi đè lẫn nhau — `src/store/storage.ts`

**Hiện tượng:** effect autosave trong `App.tsx` chạy debounce 700 ms sau *mỗi* thay đổi state. Mỗi lần gọi, `saveGameToLocal` lại tiến con trỏ `auto1 → auto2 → auto3 → auto1`. Chỉ cần người chơi bấm vài nút trong cùng một tháng là cả 3 slot đều chứa **cùng một tháng**, mất hoàn toàn khả năng quay lui.

**Cách sửa:**
- Thêm `resolveAutosaveSlot(state)`: nếu đã có slot đang giữ đúng `year-month` thì ghi đè slot đó; chỉ khi **sang tháng mới** mới tiến con trỏ.
- Thêm chỉ mục nhẹ `de_vuong_chi_lo_autosave_index` (vài chục byte, dạng `{ auto1: '12-3' }`) để biết slot nào giữ tháng nào **mà không phải `JSON.parse` 3 bản lưu đầy đủ** mỗi 700 ms.
- Con trỏ chỉ xoay khi thực sự ghi vào slot mà con trỏ đang trỏ tới (`rotates`), tránh xoay "ma".
- Bỏ việc ghi thêm khoá v1 `de_vuong_chi_lo_save_v1` mỗi lần autosave: bản lưu đầy đủ chiếm gần gấp đôi dung lượng và rất dễ chạm hạn mức `localStorage`. Khoá cũ **vẫn được đọc** để nâng cấp.

**Kết quả:** 3 slot luôn là 3 tháng khác nhau; tháng thứ 4 ghi đè mốc cũ nhất.

### 2.2. `ModalShell` cướp focus — `src/components/ModalShell.tsx`

**Hiện tượng:** `useEffect(..., [onClose])` mà `onClose` hầu như luôn là arrow function inline (`() => setActiveModal('NONE')`). Mỗi lần component cha render, effect chạy lại → gọi `focus()` về phần tử đầu tiên trong modal → người chơi đang gõ trong ô nhập bị nhảy con trỏ.

**Cách sửa:**
- `onClose` giữ trong `useRef`, effect chạy **đúng một lần** khi mở.
- Thêm **modal stack** (`modalStack: symbol[]`): chỉ lớp trên cùng nhận `Esc` và `Tab`; nhờ vậy hộp xác nhận lồng trong một modal không đóng cả hai.
- `lockBodyScroll`/`unlockBodyScroll` đếm số lớp: đóng modal trên không làm nền cuộn lại khi modal dưới vẫn mở.
- Khi đóng, chỉ trả focus nếu phần tử gốc còn trong DOM (`document.contains`).

### 2.3. Esc đóng modal bắt buộc — `src/App.tsx`

**Hiện tượng:** handler Esc toàn cục trong `App` đóng mọi modal trừ `END_OF_MONTH`; `SUCCESSION` vẫn bị đóng, và handler này còn chồng với `ModalShell`.

**Cách sửa:** gỡ handler toàn cục. Quyền Esc thuộc về `ModalShell`; modal bắt buộc **không truyền `onClose`** nên không thể bỏ qua bằng Esc hay chạm nền.

### 2.4. Disabled button không giải thích được lý do — `src/components/ImperialButton.tsx`

Nút disabled không nhận focus, nên `disabledReason` nằm trong `sr-only`/`title` gần như vô hình với người dùng thường. Nay lý do hiện thành **dòng chữ cảnh báo** ngay dưới nhãn (màu `text-warning`).

---

## 3. Nâng cấp mới

### 3.1. Lưu trữ
- `SaveSourceId = SaveSlotId | 'legacy'`: bản lưu v1 đơn lẻ trở thành nguồn nạp hợp lệ, hiện trong danh sách khi **chưa có slot nào** (kèm ghi chú "nạp rồi lưu lại để chuyển sang hệ 3 ấn triện").
- `getLastStorageError()` + `describeStorageError()`: phân biệt `QuotaExceededError` (bộ nhớ đầy) và `SecurityError` (chế độ riêng tư / chặn cookie) thay vì câu "không lưu được" chung chung.
- `readSlotMeta` không còn chạy `validateGameState` (migrate toàn bộ: quan lại, hậu cung, tỉnh thành…) cho 6 slot mỗi lần lưu — chỉ đọc vài trường hiển thị.

### 3.2. Màn tiêu đề — `src/components/TitleScreen.tsx`
- Bảng "Ấn triện lưu trữ" thu gọn/mở: mỗi dòng hiện `label · loại · dynastyName · eraName năm · Tháng · savedAt`.
- Phím Enter/Space không cướp khi focus đang ở `INPUT`/`TEXTAREA`/`SELECT`/`BUTTON`.

### 3.3. Sổ Biên Niên — `src/components/ChronicleSaveModal.tsx`
- Thêm khối **"Ba Mốc Tự Động"** cho phép nạp/ quay lui từng mốc, song song với 3 slot thủ công.

### 3.4. A11y
- `aria-label`/`aria-haspopup`/`aria-expanded`/`aria-current`/`aria-pressed` cho hotspot bàn ngự án, dock, drawer, bảng lục bộ, chọn tạo triều đại, picker tấu chương.
- `ModalFallback` có `role="status"` + `aria-live="polite"`.
- Modal: `role="dialog"`, `aria-modal`, `aria-labelledby`/`aria-label`, focus trap Tab/Shift+Tab, trả focus về nơi cũ.
- `index.html`: bỏ `maximum-scale=1.0, user-scalable=no` (cho phép zoom), thêm `viewport-fit=cover`, `theme-color`, `color-scheme`.

### 3.5. Hiệu năng
- `vite.config.ts` thêm `manualChunks`: tách `vendor-react` (210 kB) và `vendor-icons` (24,5 kB).
- Code-split 4 modal nặng bằng `lazy()` + `<Suspense fallback={<ModalFallback/>}>`: `MilitaryModal`, `OfficialsModal`, `TreasuryModal`, `WorldMapModal`.
- **Bundle chính: 619 kB → 310 kB** (gzip 84,6 kB), hết cảnh báo chunk >500 kB.

### 3.6. Độ bền giao diện
- `src/components/ErrorBoundary.tsx`: chặn lỗi render, có "Tải lại và tiếp tục" / "Thử hiển thị lại"; bọc ngoài `ToastProvider` trong `main.tsx`.
- `index.html` có boot splash 印 + "ĐANG MỞ CỬU MÔN", gỡ sau 2 `requestAnimationFrame` với fade 400 ms (tôn trọng `prefers-reduced-motion`).
- 15 modal chuyển sang `ModalShell` dùng chung; hộp xác nhận kết thúc tháng dùng `ModalShell elevated`.

---

## 4. Kiểm thử

Toàn bộ kiểm tra chạy tại sandbox `/tmp/opencode/tc` (dự án trên sdcard không `npm install` được — `EACCES`).

| Kiểm tra | Kết quả |
|----------|---------|
| `npx tsc --noEmit` | ✅ sạch (strict + noUnusedLocals + noUnusedParameters) |
| `npx vite build` | ✅ OK, bundle chính 309,6 kB |
| `npx tsx sim-check.ts` | ✅ ALL CHECKS PASSED (120 tháng × 9 tổ hợp) |
| `npx tsx slot-check.ts` | ✅ SLOT CHECKS PASSED (25/25) |

Test lưu trữ đã bổ sung cho hành vi mới:
- Cùng tháng ghi nhiều lần → chỉ 1 autosave, con trỏ không xoay.
- Sang tháng mới → con trỏ tiến, slot cũ giữ nguyên, đủ 3 tháng khác nhau.
- Tháng thứ 4 → ghi đè mốc cũ nhất, vẫn 3 mốc.
- Chỉ mục `autosave_index` ánh xạ đúng 3 slot ↔ 3 tháng.
- Bản lưu v1: hiện khi trống slot, nạp được, ẩn khi đã có slot.
- Lỗi quota: trả `false` và thông điệp có chữ "đầy".

---

## 5. Rủi ro còn lại / việc nên làm tiếp

1. **Chưa test trên thiết bị thật.** Mọi kiểm tra là tĩnh (tsc/build) và mô phỏng logic; chưa chạy UI trong trình duyệt/điện thoại. Nên thử: mở modal lồng nhau, gõ ô nhập, xoay màn hình, chế độ riêng tư.
2. **Chưa có test tự động cho UI.** `ModalShell` (focus trap, modal stack) và `TitleScreen` chỉ được review bằng mắt; nên thêm Vitest + Testing Library nếu muốn chắc chắn lâu dài.
3. **Bản lưu v1 chưa được migrate tự động sang slot.** Người chơi phải nạp rồi lưu lại; có thể thêm nút "Chuyển sang hệ 3 ấn triện" một chạm.
4. **`readSlotMeta` đọc nhẹ nhưng `loadGameFromSlot` vẫn validate đầy đủ.** Nếu sau này thêm nhiều trường nặng, cân nhắc tách "đọc meta" và "nạp state" rõ hơn nữa.
5. **Chỉ mục autosave có thể lệch** nếu người dùng xoá `localStorage` thủ công từng phần. Đã có fallback dựng lại một lần, nhưng nên theo dõi.

---

## 6. Danh sách tệp thay đổi trong đợt này

**Tạo mới**
- `src/components/ModalShell.tsx` (196 dòng)
- `src/components/ErrorBoundary.tsx` (73 dòng)

**Sửa**
- `src/store/storage.ts` — autosave theo tháng, chỉ mục, `legacy`, lỗi quota, `readSlotMeta` nhẹ
- `src/App.tsx` — lazy modal, bỏ Esc toàn cục, `handleLoadSlot`, `saveSlots`
- `src/components/TitleScreen.tsx` — bảng chọn bản lưu
- `src/components/ChronicleSaveModal.tsx` — khối "Ba Mốc Tự Động"
- `src/components/ImperialPalaceView.tsx` — `ModalShell` cho hộp xác nhận, a11y hotspot/dock/drawer
- `src/components/MorningCourtModal.tsx` — `aria-current`, nhóm lục bộ
- `src/components/CharacterCreationModal.tsx` — `aria-pressed`
- `src/components/ImperialButton.tsx` — hiện lý do disabled
- `src/main.tsx` — `StrictMode` + `ErrorBoundary`, gỡ boot splash
- `index.html` — boot splash, meta viewport/theme
- `vite.config.ts` — `manualChunks`
- 14 modal còn lại — chuyển sang `ModalShell`

---

## 7. Ghi chú vận hành

Quy trình kiểm tra sau mỗi thay đổi:

```bash
cd /mnt/sdcard/Download/QuarkDownloads/hoangde
cp -r src/. /tmp/opencode/tc/src/
cp index.html tsconfig.json vite.config.ts /tmp/opencode/tc/
cd /tmp/opencode/tc
npx tsc --noEmit && npx vite build && npx tsx sim-check.ts && npx tsx slot-check.ts
```
