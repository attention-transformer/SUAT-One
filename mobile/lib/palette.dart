import 'package:material_ui/material_ui.dart';

const jade = Color(0xff116550),
    paper = Color(0xfff7f8f4),
    ink = Color(0xff192c27);
const curve = BorderRadius.all(Radius.circular(18));
const figures = [FontFeature.tabularFigures()];
const feedbackTime = Duration(milliseconds: 90);
const slideTime = Duration(milliseconds: 140);
Duration motionTime(BuildContext c, Duration time) =>
    MediaQuery.maybeDisableAnimationsOf(c) == true ? Duration.zero : time;
Color accent(BuildContext c) => Theme.of(c).colorScheme.primary;
Color muted(BuildContext c) => Theme.of(c).colorScheme.onSurfaceVariant;
Color sheet(BuildContext c) => Theme.of(c).colorScheme.surface;
Color edge(BuildContext c) => Theme.of(c).colorScheme.outlineVariant;
TextStyle strong(double size, {Color? color}) => TextStyle(
  fontSize: size,
  height: 1.36,
  fontWeight: FontWeight.w600,
  letterSpacing: 0,
  color: color,
  fontFeatures: figures,
);
TextStyle sub(BuildContext c) => TextStyle(
  fontSize: 13,
  height: 1.55,
  color: muted(c),
  letterSpacing: .1,
  fontFeatures: figures,
);

ThemeData dailyTheme(bool night) {
  final colors =
      ColorScheme.fromSeed(
        seedColor: jade,
        brightness: night ? Brightness.dark : Brightness.light,
      ).copyWith(
        primary: night ? const Color(0xff99dcc3) : jade,
        primaryContainer: night
            ? const Color(0xff254739)
            : const Color(0xffe0f1e7),
        onPrimary: night ? const Color(0xff073427) : Colors.white,
        surface: night ? const Color(0xff1a2b25) : Colors.white,
        onSurface: night ? const Color(0xffecf5ee) : ink,
        onSurfaceVariant: night
            ? const Color(0xffb0c6bd)
            : const Color(0xff566961),
        outlineVariant: night
            ? const Color(0xff344b40)
            : const Color(0xffe0e7e2),
      );
  final base = ThemeData(
    colorScheme: colors,
    useMaterial3: true,
    scaffoldBackgroundColor: night ? const Color(0xff11201b) : paper,
    visualDensity: VisualDensity.standard,
  );
  return base.copyWith(
    appBarTheme: AppBarTheme(
      backgroundColor: base.scaffoldBackgroundColor,
      surfaceTintColor: Colors.transparent,
      foregroundColor: colors.onSurface,
      elevation: 0,
      scrolledUnderElevation: 0,
    ),
    dividerTheme: DividerThemeData(
      space: 1,
      thickness: .7,
      color: colors.outlineVariant,
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 68,
      backgroundColor: colors.surface,
      indicatorColor: colors.primaryContainer,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => TextStyle(
          fontSize: 12,
          fontWeight: s.contains(WidgetState.selected)
              ? FontWeight.w600
              : FontWeight.w400,
          color: s.contains(WidgetState.selected)
              ? colors.primary
              : colors.onSurfaceVariant,
        ),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(
          size: 23,
          color: s.contains(WidgetState.selected)
              ? colors.primary
              : colors.onSurfaceVariant,
        ),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 8),
      ),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: colors.surface,
      showDragHandle: true,
    ),
  );
}

Widget block(BuildContext c, List<Widget> children) => Material(
  color: sheet(c),
  clipBehavior: Clip.antiAlias,
  shape: RoundedRectangleBorder(
    side: BorderSide(color: edge(c), width: .8),
    borderRadius: curve,
  ),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (int i = 0; i < children.length; i++) ...[
        if (i > 0)
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 18),
            child: Divider(),
          ),
        children[i],
      ],
    ],
  ),
);
Widget heading(
  BuildContext c,
  String label, [
  String? action,
  VoidCallback? tap,
]) => Padding(
  padding: const EdgeInsets.fromLTRB(2, 17, 0, 5),
  child: ConstrainedBox(
    constraints: const BoxConstraints(minHeight: 44),
    child: Row(
      children: [
        Expanded(
          child: Semantics(header: true, child: Text(label, style: strong(19))),
        ),
        if (action != null) TextButton(onPressed: tap, child: Text(action)),
      ],
    ),
  ),
);
Widget cell(
  BuildContext c,
  IconData icon,
  String label,
  VoidCallback tap, {
  String? subtitle,
  String? value,
}) => InkWell(
  onTap: tap,
  child: Padding(
    padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 16),
    child: Row(
      children: [
        Icon(icon, size: 22, color: accent(c)),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: strong(15.5)),
              if (subtitle != null) ...[
                const SizedBox(height: 4),
                Text(subtitle, style: sub(c)),
              ],
            ],
          ),
        ),
        if (value != null) ...[
          const SizedBox(width: 8),
          Expanded(
            child: Text(value, style: sub(c), textAlign: TextAlign.end),
          ),
        ],
        const SizedBox(width: 6),
        Icon(Icons.chevron_right_rounded, size: 20, color: muted(c)),
      ],
    ),
  ),
);
Widget note(BuildContext c, String label) => Padding(
  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 12),
  child: Text(label, style: sub(c)),
);
Widget spacer([double h = 14]) => SizedBox(height: h);
