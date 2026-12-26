# DESIGN_TOKENS.md — AI Running Coach (Pass 2)

## 1. Visual Direction
- **Feeling (3 words):** Tối giản, sắc nét, thể thao (*Minimal, sharp, athletic*).
- **Primary Theme:** Dark Mode Red–Black (`#0D0D0F` carbon page, `#16161A` tile, `#202026` cell) with sporty green/yellow status accents used **strictly on data**.
- **Accent Rule (1 sentence):** *Màu đỏ (`#E53935`) chỉ đánh dấu hành động chính đang kích hoạt, nhịp trực tiếp (live beat) hoặc cảnh báo ghi đè an toàn khẩn cấp.*

## 2. Color Tokens
| Token | Hex | Role |
|---|---|---|
| `--bg-page` | `#0D0D0F` | Nền trang chính (flat carbon, không glow/blob/grain) |
| `--bg-tile` | `#16161A` | Bề mặt thẻ (elevation bằng tone, không viền nặng) |
| `--bg-cell` | `#202026` | Ô con / input / thanh tiến độ nền |
| `--text-primary` | `#F5F5F7` | Tiêu đề, số liệu chính (Contrast > 15:1) |
| `--text-secondary` | `#A1A1AA` | Nội dung mô tả (Contrast > 7:1) |
| `--text-muted` | `#71717A` | Nhãn phụ, đơn vị |
| `--accent-red` | `#E53935` | Primary active / Live / Critical Override |
| `--status-green` | `#22C55E` | Data only: Đạt chuẩn / Zone 2 an toàn / Cadence tối ưu |
| `--status-yellow` | `#EAB308` | Data only: Cảnh báo / +10% Volume Cap / Leg Day Override |

## 3. Typography
- **Display:** `Space Grotesk` (headings, nav title, hero numbers)
- **Body:** `Inter` (16px base, sentence case — no all-caps eyebrow labels)
- **Numerals:** `JetBrains Mono` (`font-variant-numeric: tabular-nums`)

## 4. Spacing & Radius
- **Spacing scale (strict):** `4, 8, 12, 16, 24, 32, 48, 64px`
- **Radius:** `12px` tiles, `8px` controls/buttons/inputs
- **Tap targets:** `≥ 44px` everywhere
- **Motion:** `150–250ms` ease-out, touch-down feedback, respects `prefers-reduced-motion: reduce`.
