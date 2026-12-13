#!/usr/bin/env python3
"""
麻升智能工作室 - 构建脚本
将 partials 内联到 index.html，生成单文件 dist/index.html 用于生产部署。

用法：python build.py
输出：dist/index.html
"""

import json
import os
import re
import shutil
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from xml.sax.saxutils import escape as xml_escape

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, 'dist')
SITE_URL = 'https://msznsi.com'

def read_file(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()

def build_site_json():
    """生成 dist/site.json：供智能体读取的机器可读站点讯息。

    数据全部取自页面同源的 data/*.json（白名单字段），与真人可见内容
    保持一致；绝不输出 config.json 中的 API 地址、token 等非公开配置。
    """
    import json as _json

    def load(name):
        return _json.loads(read_file(os.path.join(ROOT, 'data', name)))

    base = load('config.json')['base']
    founder = load('profile.json')['founder']
    pricing = load('pricing.json')
    faqs = load('faqs.json')
    blogs = load('blogs.json')

    services = []
    for plan_id, plan in pricing.items():
        services.append({
            'id': plan_id,
            'audience': 'ToB' if plan_id.startswith('b_') else 'ToC',
            'title': plan['title'],
            'priceCNY': int(plan['price'].replace(',', '')),
            'priceDisplay': '¥' + plan['price'],
            'priceNote': plan['desc'],
            'features': plan['features'],
        })

    site = {
        'schemaVersion': 1,
        'name': base['brand'],
        'alternateName': base['brandEn'],
        'url': 'https://msznsi.com/',
        'language': 'zh-CN',
        'description': '麻升智能工作室：提供企业级 AI 自动化工作流定制与数字人文视听资产创作（墨影聆风），一人公司，创始人级别端到端交付。',
        'audience': ['human', 'ai-agent'],
        'sourceOfTruth': 'https://msznsi.com/',
        'generatedFrom': ['data/config.json (base)', 'data/profile.json (founder)',
                          'data/pricing.json', 'data/faqs.json', 'data/blogs.json'],
        'note': '本文件由构建脚本从官网页面同源数据生成，内容与官网页面一致；价格以官网当前展示为准，页面中的示例/演示数据不构成承诺，正式合作请通过联系方式确认。',
        'contact': {
            'email': base['email'],
            'wechat': base['wechat'],
        },
        'founder': {
            'name': founder['name'],
            'role': founder['role'],
            'philosophy': founder['philosophy'],
            'techStack': founder['techStack'],
        },
        'services': services,
        'faqs': [{'question': f['q'], 'answer': f['a']} for f in faqs],
        'blog': {
            'count': len(blogs),
            'location': 'https://msznsi.com/#view-blog',
            'note': '官网为单页站点，文章在博客板块内打开，无独立文章 URL；请按标题在博客板块检索。',
            'articles': [{
                'id': b['id'], 'title': b['title'], 'date': b['date'],
                'category': b['category'], 'readTime': b['readTime'],
                'summary': b['summary'],
            } for b in blogs],
        },
        'links': {
            'home': 'https://msznsi.com/',
            'llmsTxt': 'https://msznsi.com/llms.txt',
            'robotsTxt': 'https://msznsi.com/robots.txt',
            'sitemapXml': 'https://msznsi.com/sitemap.xml',
            'siteJson': 'https://msznsi.com/site.json',
        },
    }

    out_path = os.path.join(DIST, 'site.json')
    with open(out_path, 'w', encoding='utf-8') as f:
        _json.dump(site, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'  [OK] site.json -> dist/site.json ({len(services)} 服务, '
          f'{len(faqs)} FAQ, {len(blogs)} 篇博客索引)')
def build_feed_xml():
    """由页面同源 data/blogs.json 生成博客 RSS 2.0 订阅源 feed.xml。

    真人可用阅读器订阅，智能体可按标准格式获取文章标题/日期/分类/摘要；
    条目链接使用站内已支持的 #blog=<id> 直达阅读器。内容与页面同源，
    不手工维护第二份。根目录与 dist/ 各写一份：前者供本地开发服务直接
    访问，后者供 Cloudflare Pages 部署。
    """
    blogs = json.loads(read_file(os.path.join(ROOT, 'data/blogs.json')))
    items = sorted(blogs, key=lambda b: (b['date'], b['id']), reverse=True)
    tz = timezone(timedelta(hours=8))  # Asia/Shanghai

    def rfc822(date_str):
        dt = datetime.strptime(date_str, '%Y-%m-%d').replace(tzinfo=tz)
        return format_datetime(dt)

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
        '  <channel>',
        '    <title>麻升智能工作室博客</title>',
        f'    <link>{SITE_URL}/</link>',
        '    <description>深度解析 Multi-Agent 架构与 AGI 落地实践，'
        '含架构前沿、同城实体、自媒体IP、学术科研、职场效能分类文章。</description>',
        '    <language>zh-CN</language>',
        f'    <atom:link href="{SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>',
    ]
    if items:
        lines.append(f'    <lastBuildDate>{rfc822(items[0]["date"])}</lastBuildDate>')
    for b in items:
        link = f'{SITE_URL}/#blog={b["id"]}'
        lines += [
            '    <item>',
            f'      <title>{xml_escape(b["title"])}</title>',
            f'      <link>{xml_escape(link)}</link>',
            f'      <guid isPermaLink="true">{xml_escape(link)}</guid>',
            f'      <pubDate>{rfc822(b["date"])}</pubDate>',
            f'      <category>{xml_escape(b["category"])}</category>',
            f'      <description>{xml_escape(b["summary"])}</description>',
            '    </item>',
        ]
    lines += ['  </channel>', '</rss>', '']
    feed = '\n'.join(lines)

    for out in (os.path.join(ROOT, 'feed.xml'), os.path.join(DIST, 'feed.xml')):
        with open(out, 'w', encoding='utf-8') as f:
            f.write(feed)
    print(f'  [OK] data/blogs.json -> feed.xml + dist/feed.xml ({len(items)} 篇)')

def build():
    # 1. 读取 index.html 骨架
    html = read_file(os.path.join(ROOT, 'index.html'))

    # 2. 移除 partials-loader.js 的 script 标签（生产环境不需要）
    html = re.sub(
        r'\s*<script src="js/partials-loader\.js(?:\?[^"]*)?"></script>\s*\n?',
        '\n',
        html
    )

    # 3. 将每个 <div id="partial-xxx"></div> 替换为对应 partial 文件内容
    def replace_partial(match):
        div_full = match.group(0)
        partial_id = match.group(1)


        partial_map = {
            'nav':       'partials/nav.txt',
            'home':      'partials/home/home.txt',
            'masheng':   'partials/masheng/masheng.txt',
            'moying':    'partials/moying/moying.txt',
            'cases':     'partials/cases.txt',
            'solutions': 'partials/solutions.txt',
            'arsenal':   'partials/arsenal.txt',
            'blog':      'partials/blog.txt',
            'dashboard': 'partials/dashboard.txt',
            'trust':     'partials/trust.txt',
            'contact':   'partials/contact.txt',
            'footer':    'partials/footer.txt',
            'modals':    'partials/modals.txt',
        }

        name = partial_id.replace('partial-', '')
        rel_path = partial_map.get(name)
        if not rel_path:
            print(f'  [WARN] 未知 partial: {partial_id}')
            return div_full

        full_path = os.path.join(ROOT, rel_path)
        if not os.path.exists(full_path):
            print(f'  [WARN] 文件不存在: {rel_path}')
            return div_full

        content = read_file(full_path)

        print(f'  [OK] {rel_path} -> #{partial_id}')
        return content

    # 匹配所有 partial placeholder（支持 div/section/footer 等标签）
    html = re.sub(
        r'<(?:div|section|footer) id="(partial-[^"]+)"[^>]*>\s*</(?:div|section|footer)>',
        replace_partial,
        html
    )

    # 4. 合并 CSS 为内联（使用正则匹配，容忍 ?v=x 等版本参数）
    css_files = ['css/base.css', 'css/components.css', 'css/sections/cases.css']
    css_combined = '\n'.join(read_file(os.path.join(ROOT, f)) for f in css_files)
    css_pattern = r'\s*<link rel="stylesheet" href="css/base\.css(?:\?[^"]*)?">\s*\n?\s*<link rel="stylesheet" href="css/components\.css(?:\?[^"]*)?">\s*\n?\s*<link rel="stylesheet" href="css/sections/cases\.css(?:\?[^"]*)?">'
    html, count = re.subn(css_pattern, lambda m, c=css_combined: f'\n    <style>\n{c}\n    </style>\n', html)
    if count == 0:
        # Fallback if regular expression fails due to structure changes
        html = html.replace(
            '    <link rel="stylesheet" href="css/base.css">\n    <link rel="stylesheet" href="css/components.css">\n    <link rel="stylesheet" href="css/sections/cases.css">',
            f'    <style>\n{css_combined}\n    </style>'
        )

    # 5. 内联 JSON 数据为同步脚本（生产环境不需要 fetch）
    import json as _json
    json_files = {
        'data/config.json':       'MSZN_GLOBAL_CONFIG',
        'data/dashboard.json':    'DASHBOARD_DATA',
        'data/profile.json':      '_PROFILE',
        'data/policies.json':     '_POLICIES',
        'data/manifesto.json':    '_MANIFESTO',
        'data/metrics.json':      '_METRICS',
        'data/pain-points.json':  '_PAIN_POINTS',
        'data/guarantees.json':   '_GUARANTEES',
        'data/blueprints.json':   '_BLUEPRINTS',
        'data/c-blueprints.json': '_C_BLUEPRINTS',
        'data/resources.json':    '_RESOURCES',
        'data/daily-agents.json': '_DAILY_AGENTS',
        'data/digital-employees.json': '_DIGITAL_EMPLOYEES',
        'data/pricing.json':      '_PRICING',
        'data/faqs.json':         '_FAQS',
        'data/testimonials.json': '_TESTIMONIALS',
        'data/blogs.json':        '_BLOGS',
        'data/demands.json':      '_DEMANDS',
        'data/sandbox-mocks.json': '_SANDBOX_MOCKS',
        'data/gallery.json':      '_GALLERY',
    }
    json_scripts = []
    for path, var in json_files.items():
        data = _json.loads(read_file(os.path.join(ROOT, path)))
        json_scripts.append(f'    <script>window.{var} = {_json.dumps(data, ensure_ascii=False)};</script>')
    json_inline = '\n'.join(json_scripts)

    # 组装 LOCAL_CMS_DATA 的同步脚本
    local_cms_assembly = '''    <script>
    (function() {
        var c = window.MSZN_GLOBAL_CONFIG;
        var p = window._PROFILE;
        window.LOCAL_CMS_DATA = {
            base: c.base, founder: p.founder, security: p.security,
            media: c.media, api: c.api, agents: c.agents,
            policies: window._POLICIES,
            content: {
                manifesto: window._MANIFESTO, metrics: window._METRICS,
                painPoints: window._PAIN_POINTS, guarantees: window._GUARANTEES,
                blueprints: window._BLUEPRINTS, cBlueprints: window._C_BLUEPRINTS,
                resources: window._RESOURCES, dailyAgents: window._DAILY_AGENTS,
                digitalEmployees: window._DIGITAL_EMPLOYEES, pricing: window._PRICING,
                faqs: window._FAQS, testimonials: window._TESTIMONIALS,
            },
            blogs: window._BLOGS, demands: window._DEMANDS,
            sandboxMocks: window._SANDBOX_MOCKS, gallery: window._GALLERY,
        };
    })();
    </script>'''

    # 替换 config.js 和 data.js 的 script 标签为内联数据
    html = html.replace('    <script src="js/config.js"></script>', json_inline + '\n' + local_cms_assembly)
    html = html.replace('    <script src="js/data.js"></script>\n', '')

    # 6. 内联其余 JS 文件 (使用正则匹配，容忍 ?v=x 等版本参数)
    js_files = [
        'js/partials-loader.js',
        'js/app.js',
        'js/dify.js',
        'js/workspace.js',
        'js/components/workspace-song-poetry.js',
        'js/components/workspace-poet.js',
        'js/components/workspace-local-promo.js',
        'js/components/workspace-blog-rag.js',
        'js/cases.js'
    ]
    for f in js_files:
        full_path = os.path.join(ROOT, f)
        if not os.path.exists(full_path):
            continue
        content = read_file(full_path)
        
        escaped_f = re.escape(f)
        pattern = r'\s*<script src="' + escaped_f + r'(?:\?[^"]*)?"></script>\s*\n?'
        
        html, count = re.subn(pattern, lambda m, c=content: f'\n    <script>\n{c}\n    </script>\n', html, count=1)
        if count == 0:
            # Fallback if no query string was matched
            tag = f'    <script src="{f}"></script>'
            if tag in html:
                html = html.replace(tag, f'    <script>\n{content}\n    </script>', 1)

    # 6. 输出到 dist/
    os.makedirs(DIST, exist_ok=True)
    out_path = os.path.join(DIST, 'index.html')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(html)

    # 复制静态资源
    assets_src = os.path.join(ROOT, 'assets')
    assets_dst = os.path.join(DIST, 'assets')
    if os.path.exists(assets_src):
        if os.path.exists(assets_dst):
            shutil.rmtree(assets_dst)
        shutil.copytree(assets_src, assets_dst)

    # 复制 SEO 与智能体入口文件到 dist/（Cloudflare Pages 需直接 serving）
    for seo_file in ('robots.txt', 'sitemap.xml', 'llms.txt', 'manifest.webmanifest', 'favicon.ico'):
        seo_src = os.path.join(ROOT, seo_file)
        if os.path.exists(seo_src):
            shutil.copy2(seo_src, os.path.join(DIST, seo_file))
            print(f'  [OK] {seo_file} -> dist/{seo_file}')
        else:
            print(f'  [WARN] 文件不存在: {seo_file}')

    # 生成机器可读站点讯息 dist/site.json（智能体稳定获取路径）
    build_site_json()
    # 生成博客 RSS 订阅源（真人订阅 + 智能体标准格式获取文章讯息）
    build_feed_xml()

    size_kb = os.path.getsize(out_path) / 1024
    print(f'\n构建完成: {out_path} ({size_kb:.0f} KB)')
    print('可直接用浏览器打开 dist/index.html 部署。')

if __name__ == '__main__':
    build()
