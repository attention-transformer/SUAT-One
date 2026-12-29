import 'package:flutter/gestures.dart' show DragStartBehavior;
import 'package:material_ui/material_ui.dart';

import 'palette.dart';
import 'schedule.dart';

/// Exactly one active week. Its neighbour only exists while dragging or settling.
class WeekStrip extends StatefulWidget {
  final DailyData data;
  final DateTime now, selected;
  final ValueChanged<DateTime> onSelect;
  const WeekStrip({
    super.key,
    required this.data,
    required this.now,
    required this.selected,
    required this.onSelect,
  });

  @override
  State<WeekStrip> createState() => _WeekStripState();
}

class _WeekStripState extends State<WeekStrip>
    with SingleTickerProviderStateMixin {
  late final offset = AnimationController(
    vsync: this,
    lowerBound: -1,
    upperBound: 1,
    value: 0,
  );
  int side = 0;
  double width = 0;
  bool get reduced => MediaQuery.disableAnimationsOf(context);
  @override
  void didUpdateWidget(covariant WeekStrip oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.selected != widget.selected) {
      offset.value = 0;
      side = 0;
    }
  }

  @override
  void dispose() {
    offset.dispose();
    super.dispose();
  }

  void settle(bool commit) {
    final move = commit ? side : 0;
    void finish() {
      if (!mounted) return;
      offset.value = 0;
      setState(() => side = 0);
      if (move != 0) {
        widget.onSelect(widget.selected.add(Duration(days: move * 7)));
      }
    }

    if (reduced || side == 0) {
      finish();
      return;
    }
    // A new gesture stops this ticker, cancelling its completion callback.
    offset
        .animateTo(
          -move.toDouble(),
          duration: slideTime,
          curve: Curves.easeOutCubic,
        )
        .then((_) => finish());
  }

  @override
  Widget build(BuildContext c) => LayoutBuilder(
    builder: (c, box) {
      final current = row(c, widget.selected);
      final neighbour = side == 0 || reduced
          ? null
          : row(c, widget.selected.add(Duration(days: 7 * side)));
      final quiet = reduced;
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        dragStartBehavior: DragStartBehavior.down,
        onHorizontalDragStart: (_) {
          width = box.maxWidth;
          offset.stop();
        },
        onHorizontalDragUpdate: (details) {
          if (width <= 0 || box.maxWidth != width) return;
          offset.value = (offset.value + (details.primaryDelta ?? 0) / width)
              .clamp(-1.0, 1.0);
          final next = -offset.value.sign.toInt();
          if (next != side) setState(() => side = next);
        },
        onHorizontalDragCancel: () {
          if (side != 0) settle(false);
        },
        onHorizontalDragEnd: (d) {
          final dx = offset.value * width, v = d.primaryVelocity ?? 0;
          final committed =
              dx.abs() >= (width * .2).clamp(0, 58) ||
              (dx.abs() > 8 && v.abs() > 180 && dx * v > 0);
          settle(
            box.maxWidth == width &&
                committed &&
                !(dx * v < 0 && v.abs() > 180),
          );
        },
        child: ClipRect(
          child: AnimatedBuilder(
            animation: offset,
            child: current,
            builder: (c, child) => Stack(
              children: [
                FractionalTranslation(
                  translation: Offset(quiet ? 0 : offset.value, 0),
                  child: child,
                ),
                if (neighbour != null)
                  Positioned.fill(
                    child: IgnorePointer(
                      child: ExcludeSemantics(
                        child: FractionalTranslation(
                          translation: Offset(offset.value + side, 0),
                          child: neighbour,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      );
    },
  );

  Widget row(BuildContext c, DateTime chosen) {
    final start = monday(chosen);
    final counts = widget.data.classCounts(start);
    final today = dayOf(widget.now);
    final selected = chosen.weekday - 1;
    final quiet = reduced;
    Widget cell(int i, {bool inverted = false}) {
      final day = start.add(Duration(days: i));
      final isToday = day == today, active = i == selected;
      final ink = inverted || quiet && active;
      final colors = Theme.of(c).colorScheme;
      final foreground = ink
          ? colors.onPrimary
          : isToday
          ? accent(c)
          : colors.onSurface;
      final content = Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              isToday ? '今' : weekday(day).substring(1),
              style: sub(c).copyWith(color: ink ? foreground : muted(c)),
            ),
            spacer(4),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text('${day.day}', style: strong(17, color: foreground)),
            ),
            spacer(5),
            Container(
              width: 4,
              height: 4,
              decoration: BoxDecoration(
                color: counts[i] == 0
                    ? Colors.transparent
                    : ink
                    ? foreground
                    : accent(c),
                shape: BoxShape.circle,
              ),
            ),
          ],
        ),
      );
      if (inverted) return Expanded(child: content);
      void pick() {
        offset.stop();
        offset.value = 0;
        setState(() => side = 0);
        widget.onSelect(day);
      }

      return Expanded(
        child: Semantics(
          button: true,
          selected: active,
          excludeSemantics: true,
          onTap: pick,
          label: '${fmtDay(day)} ${weekday(day)}，${counts[i]} 项',
          child: Material(
            color: quiet && active ? accent(c) : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
            child: InkWell(
              key: ValueKey('day-${keyOf(day)}'),
              borderRadius: BorderRadius.circular(12),
              onTap: pick,
              child: content,
            ),
          ),
        ),
      );
    }

    return Stack(
      key: ValueKey(start),
      children: [
        Row(children: [for (int i = 0; i < 7; i++) cell(i)]),
        if (!quiet)
          Positioned.fill(
            child: IgnorePointer(
              child: ExcludeSemantics(
                child: TweenAnimationBuilder<double>(
                  duration: slideTime,
                  curve: Curves.easeOutCubic,
                  tween: Tween(end: selected.toDouble()),
                  builder: (c, x, child) =>
                      ClipRRect(clipper: _DayMask(x), child: child),
                  child: ColoredBox(
                    color: accent(c),
                    child: Row(
                      children: [
                        for (int i = 0; i < 7; i++) cell(i, inverted: true),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Reveal the inverse foreground and background together, never pale on pale.
class _DayMask extends CustomClipper<RRect> {
  final double index;
  const _DayMask(this.index);
  @override
  RRect getClip(Size size) {
    final w = size.width / 7;
    return RRect.fromRectAndRadius(
      Rect.fromLTWH(w * index, 0, w, size.height),
      const Radius.circular(12),
    );
  }

  @override
  bool shouldReclip(_DayMask oldClipper) => index != oldClipper.index;
}
