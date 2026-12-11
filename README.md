# Таймер стримов Dawgonosik

Сайт показывает, сколько времени прошло с окончания последнего стрима Dawgonosik на Twitch. Второй таймер всегда показывает условное время на два часа вперёд по МСК. Готовые файлы сайта находятся в `dist/`. Для локального просмотра откройте `dist/index.html` в браузере.

## GitHub Pages

1. Создайте пустой репозиторий на GitHub и отправьте в его ветку `main` файлы проекта, включая `dist/` и `.github/workflows/pages.yml`.
2. В репозитории откройте **Settings → Pages** и выберите **GitHub Actions** в поле **Source**.
3. Откройте **Actions → Deploy to GitHub Pages** и нажмите **Run workflow** для ветки `main`. После успешного запуска адрес сайта появится в **Settings → Pages**. Последующие изменения в `main` запустят публикацию автоматически.

Workflow публикует содержимое `dist/`. Пакеты, сборка, сервер и ключи API не нужны. Для работы таймера браузер получает статус канала и отметку о последнем выходе в эфир через публичный API IVR.

[Документация GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
