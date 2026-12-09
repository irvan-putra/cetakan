import 'package:cetakan_flutter/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('the demo shows its line', (WidgetTester tester) async {
    await tester.pumpWidget(const CetakanApp());
    expect(find.text('cetakan: Flutter, built with Gradle'), findsOneWidget);
  });
}
