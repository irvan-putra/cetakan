import 'package:flutter/material.dart';

void main() => runApp(const CetakanApp());

/// The whole demo: one screen, one line of text. Replace it with your app.
class CetakanApp extends StatelessWidget {
  const CetakanApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(
      home: Scaffold(
        body: Center(child: Text('cetakan: Flutter, built with Gradle')),
      ),
    );
  }
}
