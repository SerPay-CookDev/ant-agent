# Как это превращается в Android-приложение

Веб-версия — не демо-игрушка, а ядро. Ядро уже умеет всё, что нужно агенту: видеть
элементы экрана, нажимать их, вводить текст, листать, звать коннекторы, звать других агентов.
Android-приложение должно лишь заменить **источник экрана**.

## 1. Интерфейс DeviceBridge

Сейчас есть \`lib/device/simulator.ts\` — виртуальный девайс. Он реализует тот же контракт,
который получит нативный модуль:

    interface DeviceBridge {
      read(): Promise<{ elements: UIElement[] }>;
      tap(el: { id?: string; x?: number; y?: number }): Promise<{ ok: boolean; message: string }>;
      swipe(from: { x: number; y: number }, to: { x: number; y: number }): Promise<...>;
      type(text: string): Promise<...>;
      scroll(direction: "up" | "down"): Promise<...>;
      back(): Promise<...>;
      launch(appId: string): Promise<...>;
    }

## 2. Нативные источники данных (Kotlin)

| Что нужно | Android API |
|---|---|
| Дерево элементов экрана | \`AccessibilityService\` + \`AccessibilityNodeInfo\` (аналог нашего \`UIElement\`) |
| Скриншот экрана (vision) | \`MediaProjection\` + \`ImageReader\` |
| Ввод текста | \`AccessibilityNodeInfo.ACTION_SET_TEXT\` или \`InputManager\` (с \`WRITE_SECURE_SETTINGS\`) |
| Жесты | \`AccessibilityService.dispatchGesture()\` |
| Запуск приложений | \`PackageManager\` + \`Intent\` |
| Уведомления | \`NotificationListenerService\` |

Именно поэтому в модели поля называются \`id\`, \`role\`, \`x/y/w/h\`, \`text\`, \`actionable\` —
они один в один ложатся на \`AccessibilityNodeInfo\`.

## 3. Мост между WebView и нативным кодом

Приложение открывает WebView с PWA (например, \`https://<твой-домен>\`), а нативный
агент поднимает локальный WebSocket:

    ws://127.0.0.1:8765

Протокол — тот же JSON, что сейчас ходит внутри приложения:

    {"tool":"screen.tap","args":{"id":"s.air"}}
    {"ok":true,"message":"Авиарежим включён"}

Тот же \`executeTool()\` из \`lib/skills/index.ts\` получает источник: \`simulator\` или \`android\`.
Ничего больше переписывать не нужно — меняется одна реализация интерфейса.

## 4. Согласие пользователя (обязательный пункт)

Перед первым запуском AccessibilityService и MediaProjection приложение обязано показать
экран согласия: что агент видит, что может нажимать, как отключить. В Manifest:

    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <service
        android:name=".AgentAccessibilityService"
        android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
        android:exported="true">
        <intent-filter>
            <action android:name="android.accessibilityservice.AccessibilityService" />
        </intent-filter>
    </service>

Опция \`settings.autoApprove\` в веб-версии — это протверждение опасных действий; в Android
она превращается в системный диалог подтверждения (appops / \`FLAG_REQUEST_FILTER_KEY_APPROVAL\`).

## 5. Сборка APK без студии

Нужен ПК только для компиляции, но её можно унести в CI:

    cd android
    ./gradlew assembleDebug

GitHub Actions с \`gradle/actions/setup-gradle\` соберёт APK на каждом пуше.
Это и есть путь «у меня нет Android Studio, но я хочу APK».

## 6. Что уже готово в веб-ядре

- [x] Формат элементов экрана (\`UIElement\`) — совпадает с \`AccessibilityNodeInfo\`
- [x] Жесты: tap / swipe / scroll / type / back / launch
- [x] Протокол вызова инструментов (function calling + теговый фолбэк)
- [x] Коннекторы (погода, Википедия, GitHub, Telegram, произвольный HTTP)
- [x] Мультиагентность: рой + делегирование
- [x] Память агента на IndexedDB → переносится в Room/DataStore без изменений API
- [ ] Родной AccessibilityService + MediaProjection
- [ ] WebSocket-мост
- [ ] Сборка APK в CI
