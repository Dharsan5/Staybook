import 'package:material_ui/material_ui.dart';

import 'dart:math' as math;

// Original cover illustration. Also used when no property photograph is supplied.
class Hills extends CustomPainter {
  const Hills();
  @override
  void paint(Canvas c, Size size) {
    c.scale(size.width / 360, size.height / 164);
    final brush = Paint();
    void box(double x, double y, double w, double h, int v) =>
        c.drawRect(Rect.fromLTWH(x, y, w, h), brush..color = Color(v));
    void dot(double x, double y, double r, int v) =>
        c.drawCircle(Offset(x, y), r, brush..color = Color(v));
    void shape(List<double> coords, int v) {
      final p = Path()..moveTo(coords[0], coords[1]);
      for (int i = 2; i < coords.length; i += 2) {
        p.lineTo(coords[i], coords[i + 1]);
      }
      c.drawPath(p..close(), brush..color = Color(v));
    }

    const night = 0xff392a62, pale = 0xfffce5ca, roof = 0xffaa513b;
    box(0, 0, 360, 164, 0xffffdbbc);
    dot(272, 55, 32, 0xfffff3cf);
    for (int i = 0; i < 3; i++) {
      final p = Path()..moveTo(0, 164);
      for (int x = 0; x <= 360; x += 2) {
        p.lineTo(
          x.toDouble(),
          83 +
              i * 19 +
              math.sin(x / 52 + i * 2) * 15 +
              math.cos(x / 18 + i) * 5,
        );
      }
      c.drawPath(
        p
          ..lineTo(360, 164)
          ..close(),
        brush..color = Color([0xffd69b96, 0xffad7793, 0xff72548b][i]),
      );
    }
    box(0, 124, 360, 40, 0xffc4a6c6);
    for (int i = 0; i < 24; i++) {
      box(
        (i * 89 % 370).toDouble(),
        126 + i % 12 * 3,
        6 + i % 4 * 5,
        1,
        0xfff6d9c2,
      );
    }
    void tree(double x, double y, double height) {
      box(x - 1, y - height, 2, height, night);
      c.drawOval(
        Rect.fromCenter(
          center: Offset(x, y - height * .63),
          width: height * .21,
          height: height * .94,
        ),
        brush..color = const Color(night),
      );
    }

    tree(326, 137, 76);
    tree(342, 140, 61);
    tree(211, 135, 43);
    box(229, 91, 83, 46, pale);
    box(289, 91, 23, 46, 0xffe09d74);
    shape([221, 92, 237, 74, 302, 74, 319, 92], roof);
    box(244, 62, 30, 35, 0xffffefcf);
    box(267, 62, 9, 34, 0xffe3a073);
    shape([239, 64, 259, 48, 281, 64], roof);
    for (final x in [240.0, 258.0, 276.0, 300.0]) {
      dot(x, 111, 6, night);
      box(x - 6, 111, 12, 21, night);
    }
    dot(256, 76, 4, night);
    box(252, 76, 8, 10, night);
    shape([
      0,
      131,
      54,
      142,
      110,
      161,
      160,
      151,
      207,
      128,
      306,
      130,
      360,
      119,
      360,
      164,
      0,
      164,
    ], night);
    for (int i = 0; i < 7; i++) {
      dot(14 + i * 9, 145 - i % 3 * 4, 11, night);
    }
    for (int i = 0; i < 3; i++) {
      final x = 134 + i * 19.0, y = 38 - i % 2 * 9.0;
      c.drawPath(
        Path()
          ..moveTo(x, y)
          ..quadraticBezierTo(x + 5, y - 1, x + 7, y + 4)
          ..quadraticBezierTo(x + 10, y - 1, x + 14, y),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5
          ..color = const Color(night),
      );
    }
  }

  @override
  bool shouldRepaint(Hills oldDelegate) => false;
}
