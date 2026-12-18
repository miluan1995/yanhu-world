import os
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.environ.get(
    "YANHU_BGRADE_DIR",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "tmp_bgrade_build")),
)
TEX_DIR = os.path.join(BASE_DIR, "tex")
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(os.path.join(BASE_DIR, "glb"), exist_ok=True)
os.makedirs(os.path.join(BASE_DIR, "qa"), exist_ok=True)

FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_REG = r"C:\Windows\Fonts\msyh.ttc"
if not os.path.exists(FONT_BOLD):
    FONT_BOLD = r"C:\Windows\Fonts\simhei.ttf"
    FONT_REG = FONT_BOLD


def load_font(size, bold=True):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)


def draw_arrow(draw, direction, cx, cy, size, color):
    s = size
    if direction == "UP":
        pts = [
            (cx, cy - s),
            (cx + s * 0.58, cy - s * 0.12),
            (cx + s * 0.24, cy - s * 0.12),
            (cx + s * 0.24, cy + s * 0.92),
            (cx - s * 0.24, cy + s * 0.92),
            (cx - s * 0.24, cy - s * 0.12),
            (cx - s * 0.58, cy - s * 0.12),
        ]
    elif direction == "RIGHT":
        pts = [
            (cx + s * 0.95, cy),
            (cx + s * 0.10, cy - s * 0.58),
            (cx + s * 0.10, cy - s * 0.24),
            (cx - s * 0.92, cy - s * 0.24),
            (cx - s * 0.92, cy + s * 0.24),
            (cx + s * 0.10, cy + s * 0.24),
            (cx + s * 0.10, cy + s * 0.58),
        ]
    else:
        pts = [
            (cx - s * 0.95, cy),
            (cx - s * 0.10, cy - s * 0.58),
            (cx - s * 0.10, cy - s * 0.24),
            (cx + s * 0.92, cy - s * 0.24),
            (cx + s * 0.92, cy + s * 0.24),
            (cx - s * 0.10, cy + s * 0.24),
            (cx - s * 0.10, cy + s * 0.58),
        ]
    draw.polygon(pts, fill=color)


def make_gantry_sign(filename, zh_title, en_sub, arrow_dir, arrow_side="left"):
    W, H = 1024, 512
    img = Image.new("RGB", (W, H), (4, 78, 152))
    draw = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        r = int(4 + 10 * (1 - abs(t - 0.35)))
        g = int(76 + 16 * (1 - abs(t - 0.35)))
        b = int(146 + 22 * (1 - abs(t - 0.35)))
        draw.line([(0, y), (W, y)], fill=(r, g, b))

    draw.rounded_rectangle([14, 14, W - 14, H - 14], radius=24, outline=(245, 248, 252), width=12)
    draw.rounded_rectangle([32, 32, W - 32, H - 32], radius=16, outline=(190, 220, 250), width=3)

    font_zh = load_font(126, bold=True)
    font_en = load_font(42, bold=True)

    if arrow_side == "left":
        arrow_cx, text_cx = 165, 605
    else:
        arrow_cx, text_cx = W - 165, 415

    draw_arrow(draw, arrow_dir, arrow_cx, H // 2, 108, (255, 255, 255))

    bbox_zh = draw.textbbox((0, 0), zh_title, font=font_zh)
    tw_zh = bbox_zh[2] - bbox_zh[0]
    draw.text((text_cx - tw_zh / 2, 118), zh_title, font=font_zh, fill=(255, 255, 255))

    bbox_en = draw.textbbox((0, 0), en_sub, font=font_en)
    tw_en = bbox_en[2] - bbox_en[0]
    draw.text((text_cx - tw_en / 2, 318), en_sub, font=font_en, fill=(225, 240, 255))

    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_signal_ped_icon(filename, mode):
    S = 512
    img = Image.new("RGB", (S, S), (12, 14, 16))
    draw = ImageDraw.Draw(img)
    draw.ellipse([20, 20, S - 20, S - 20], fill=(18, 20, 24), outline=(45, 50, 56), width=8)
    fg = (255, 42, 32) if mode == "red" else (28, 248, 120)
    glow = (120, 18, 14) if mode == "red" else (10, 96, 46)
    draw.ellipse([54, 54, S - 54, S - 54], fill=glow)
    draw.ellipse([70, 70, S - 70, S - 70], fill=(16, 18, 22))
    draw.ellipse([222, 92, 290, 160], fill=fg)

    if mode == "red":
        draw.rounded_rectangle([216, 172, 296, 295], radius=22, fill=fg)
        draw.rounded_rectangle([182, 176, 210, 282], radius=12, fill=fg)
        draw.rounded_rectangle([302, 176, 330, 282], radius=12, fill=fg)
        draw.rounded_rectangle([218, 290, 250, 418], radius=12, fill=fg)
        draw.rounded_rectangle([262, 290, 294, 418], radius=12, fill=fg)
    else:
        draw.polygon([(228, 172), (288, 172), (274, 290), (218, 290)], fill=fg)
        draw.line([(235, 195), (168, 255)], fill=fg, width=26)
        draw.line([(280, 195), (346, 260)], fill=fg, width=26)
        draw.ellipse([155, 242, 181, 268], fill=fg)
        draw.ellipse([333, 247, 359, 273], fill=fg)
        draw.line([(234, 284), (176, 410)], fill=fg, width=30)
        draw.line([(264, 284), (334, 408)], fill=fg, width=30)
        draw.ellipse([161, 395, 191, 425], fill=fg)
        draw.ellipse([319, 393, 349, 423], fill=fg)

    for y in range(28, S - 28, 12):
        draw.line([(20, y), (S - 20, y)], fill=(12, 14, 16), width=2)
    for x in range(28, S - 28, 12):
        draw.line([(x, 20), (x, S - 20)], fill=(12, 14, 16), width=2)

    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_signal_countdown(filename, digits, color_rgb):
    S = 512
    img = Image.new("RGB", (S, S), (12, 14, 16))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([22, 22, S - 22, S - 22], radius=48, fill=(18, 20, 24), outline=(45, 50, 56), width=8)
    font = load_font(275, bold=True)
    bbox = draw.textbbox((0, 0), digits, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((S - tw) / 2 - bbox[0], (S - th) / 2 - bbox[1] - 8), digits, font=font, fill=color_rgb)

    for y in range(24, S - 24, 11):
        draw.line([(24, y), (S - 24, y)], fill=(10, 12, 14), width=2)
    for x in range(24, S - 24, 11):
        draw.line([(x, 24), (x, S - 24)], fill=(10, 12, 14), width=2)

    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_ev_plate(filename, text, is_bus=True):
    W, H = 512, 128
    img = Image.new("RGB", (W, H), (190, 240, 195))
    draw = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        if is_bus:
            r = int(240 - 155 * t) if y < H * 0.25 else int(95 - 50 * t)
            g = int(215 - 35 * t)
            b = int(45 + 65 * t)
        else:
            r = int(242 - 195 * t)
            g = int(248 - 70 * t)
            b = int(242 - 140 * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b))
    draw.rounded_rectangle([4, 4, W - 4, H - 4], radius=12, outline=(25, 45, 30), width=5)
    font = load_font(74, bold=True)
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((W - tw) / 2 - bbox[0], (H - th) / 2 - bbox[1] - 2), text, font=font, fill=(14, 18, 22))
    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_bus_side_livery(filename):
    W, H = 2048, 768
    img = Image.new("RGB", (W, H), (242, 245, 248))
    draw = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        c = int(246 - 14 * t)
        draw.line([(0, y), (W, y)], fill=(c - 2, c, c + 3))

    belt_y = int(H * 0.62)
    poly_blue = [
        (0, belt_y + 38),
        (int(W * 0.22), belt_y + 18),
        (int(W * 0.55), belt_y - 26),
        (int(W * 0.85), belt_y - 68),
        (W, belt_y - 88),
        (W, H),
        (0, H),
    ]
    draw.polygon(poly_blue, fill=(14, 58, 128))

    poly_green = [
        (0, belt_y + 16),
        (int(W * 0.24), belt_y - 4),
        (int(W * 0.58), belt_y - 52),
        (int(W * 0.88), belt_y - 96),
        (W, belt_y - 114),
        (W, belt_y - 82),
        (int(W * 0.85), belt_y - 62),
        (int(W * 0.55), belt_y - 20),
        (int(W * 0.22), belt_y + 24),
        (0, belt_y + 44),
    ]
    draw.polygon(poly_green, fill=(24, 158, 86))

    draw.line(
        [
            (0, belt_y + 8),
            (int(W * 0.24), belt_y - 12),
            (int(W * 0.58), belt_y - 60),
            (int(W * 0.88), belt_y - 104),
            (W, belt_y - 122),
        ],
        fill=(56, 189, 248),
        width=8,
    )
    draw.rectangle([0, H - 36, W, H], fill=(32, 36, 42))

    for x in range(180, W - 100, 260):
        draw.line([(x, belt_y - 40), (x, H - 36)], fill=(18, 42, 85), width=2)

    f_brand = load_font(56, bold=True)
    f_sub = load_font(28, bold=True)
    f_route = load_font(64, bold=True)
    f_badge = load_font(24, bold=True)

    draw.text((480, belt_y + 42), "运城公交  YUNCHENG TRANSIT", font=f_brand, fill=(245, 250, 255))
    draw.text((484, belt_y + 114), "大运纯电动客车  ·  绿色零排放  NEW ENERGY BUS", font=f_sub, fill=(140, 235, 195))

    draw.rounded_rectangle([140, belt_y + 54, 340, belt_y + 150], radius=16, fill=(255, 255, 255))
    draw.text((178, belt_y + 62), "1 路", font=f_route, fill=(14, 58, 128))

    draw.rounded_rectangle([W - 430, belt_y + 28, W - 120, belt_y + 92], radius=10, fill=(24, 158, 86))
    draw.text((W - 405, belt_y + 42), "纯电动 EV · 安全出行", font=f_badge, fill=(255, 255, 255))

    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_bus_led_front(filename):
    W, H = 1024, 256
    img = Image.new("RGB", (W, H), (10, 12, 14))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([10, 10, W - 10, H - 10], radius=18, fill=(14, 16, 18), outline=(42, 46, 52), width=6)
    draw.text((54, 48), "1路", font=load_font(124, bold=True), fill=(255, 165, 24))
    draw.text((310, 52), "运城北站 ↔ 盐湖景区", font=load_font(62, bold=True), fill=(255, 200, 68))
    draw.text((318, 148), "YUNCHENG BUS  ·  请从前门上车", font=load_font(34, bold=True), fill=(80, 230, 140))
    for y in range(16, H - 16, 8):
        draw.line([(16, y), (W - 16, y)], fill=(8, 10, 12), width=1)
    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_taxi_door_decal(filename):
    W, H = 512, 256
    img = Image.new("RGB", (W, H), (242, 245, 247))
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, W, 86], fill=(16, 178, 172))
    draw.text((36, 14), "运 城 出 租", font=load_font(52, bold=True), fill=(255, 255, 255))
    draw.text((36, 108), "YUNCHENG TAXI", font=load_font(34, bold=True), fill=(18, 56, 104))
    draw.text((36, 158), "监督电话: 0359-12328", font=load_font(34, bold=True), fill=(36, 44, 54))
    draw.text((36, 206), "起步价 6元  ·  纯电动新能源", font=load_font(24, bold=True), fill=(16, 145, 138))
    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_taxi_roof_sign(filename):
    W, H = 512, 192
    img = Image.new("RGB", (W, H), (255, 214, 72))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([12, 12, W - 12, H - 12], radius=24, fill=(255, 224, 96), outline=(22, 92, 96), width=8)
    draw.text((48, 22), "TAXI  出租车", font=load_font(62, bold=True), fill=(18, 36, 58))
    draw.text((112, 110), "运 城 · 空 车", font=load_font(44, bold=True), fill=(200, 32, 32))
    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


def make_taxi_dash_ui(filename):
    W, H = 1024, 512
    img = Image.new("RGB", (W, H), (14, 18, 26))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([16, 16, 496, 496], radius=28, fill=(18, 26, 40), outline=(48, 120, 185), width=4)
    draw.arc([86, 86, 426, 426], start=140, end=40, fill=(32, 210, 185), width=14)
    draw.text((178, 175), "0", font=load_font(120, bold=True), fill=(240, 248, 255))
    draw.text((210, 320), "km/h", font=load_font(34, bold=True), fill=(120, 190, 230))
    draw.text((64, 418), "SOC 86% · 续航 365km", font=load_font(30, bold=True), fill=(72, 232, 148))

    draw.rounded_rectangle([528, 16, 1008, 336], radius=22, fill=(20, 32, 46), outline=(64, 148, 210), width=4)
    for gx in range(560, 1000, 64):
        draw.line([(gx, 32), (gx, 320)], fill=(34, 52, 72), width=3)
    for gy in range(48, 320, 56):
        draw.line([(544, gy), (992, gy)], fill=(34, 52, 72), width=3)
    draw.line([(580, 260), (740, 260), (740, 120), (940, 120)], fill=(42, 224, 165), width=12)
    draw.ellipse([728, 248, 752, 272], fill=(255, 220, 60))
    draw.text((558, 36), "比亚迪 DiLink  ·  解放中路 → 运城北站", font=load_font(24, bold=True), fill=(235, 245, 255))

    draw.rounded_rectangle([528, 356, 1008, 496], radius=16, fill=(18, 10, 12), outline=(85, 28, 32), width=4)
    draw.text((554, 386), "空车   ¥ 6.00", font=load_font(58, bold=True), fill=(255, 58, 46))

    out_path = os.path.join(TEX_DIR, filename)
    img.save(out_path)
    return out_path


if __name__ == "__main__":
    files = [
        make_gantry_sign("gantry_sign_AL.png", "解放中路", "JIEFANG ZHONGLU", "UP", "left"),
        make_gantry_sign("gantry_sign_AR.png", "红旗东街", "HONGQI DONGJIE", "RIGHT", "right"),
        make_gantry_sign("gantry_sign_BL.png", "河东东街", "HEDONG DONGJIE", "UP", "left"),
        make_gantry_sign("gantry_sign_BR.png", "学苑北路", "XUEYUAN BEILU", "LEFT", "right"),
        make_signal_ped_icon("signal_red.png", "red"),
        make_signal_ped_icon("signal_green.png", "green"),
        make_signal_countdown("signal_cnt_18.png", "18", (255, 52, 40)),
        make_signal_countdown("signal_cnt_24.png", "24", (32, 248, 126)),
        make_ev_plate("plate_bus_ev.png", "晋M·08866D", is_bus=True),
        make_ev_plate("plate_taxi_ev.png", "晋M·D12888", is_bus=False),
        make_bus_side_livery("bus_dayun_livery.png"),
        make_bus_led_front("bus_led_front.png"),
        make_taxi_door_decal("taxi_door_decal.png"),
        make_taxi_roof_sign("taxi_roof_sign.png"),
        make_taxi_dash_ui("taxi_dash_ui.png"),
    ]
    print(f"GENERATED {len(files)} TEXTURES IN {TEX_DIR}")
