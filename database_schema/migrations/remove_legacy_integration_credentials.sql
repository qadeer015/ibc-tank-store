DELETE FROM settings
WHERE `key` IN ('notification_endpoint', 'tinymce_api_key', 'notification_method');
