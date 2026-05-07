# Nginx config for The Reading Mansion

Add this block to `/etc/nginx/sites-enabled/default`, anywhere alongside the other `location ^~` entries (alphabetical near `/readingroom` is tidy):

```nginx
    location ^~ /mansion {
        proxy_pass http://127.0.0.1:3032;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
```

Then test and reload (you have sudo):

```bash
sudo nginx -t && sudo systemctl reload nginx
```

After reload, the Mansion is live at:
- **https://newcharterventures.com/mansion/**

Local URL (no nginx needed) is already live:
- **http://127.0.0.1:3032/mansion/**
