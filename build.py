#!/usr/bin/env python3
"""
麻升智能工作室 - 构建脚本
将 partials 内联到 index.html，生成单文件 dist/index.html 用于生产部署。

用法：python build.py
输出：dist/index.html
"""

import html as _html
import json
import os
import re
import shutil
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from xml.sax.saxutils import escape as xml_escape
from html.parser import HTMLParser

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
            'priceCNY': int(plan['price'].replace(',', '')) if plan['price'].replace(',', '').isdigit() else None,
            'priceDisplay': ('¥' + plan['price']) if plan['price'].replace(',', '').isdigit() else plan['price'],
            'priceNote': plan['desc'],
            'features': plan['features'],
        })

    site = {
        'schemaVersion': 1,
        'name': base['brand'],
        'alternateName': base['brandEn'],
        'url': 'https://msznsi.com/',
        'language': 'zh-CN',
        'description': '麻升智能工作室：企业级多智能体工程交付、超级个体获客与品牌内容产品化、数字人文视听创作（墨聆风），一人公司，创始人级别端到端交付。',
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
            'location': 'https://msznsi.com/#view=blog',
            'note': '官网为单页站点，单篇文章深链接为 https://msznsi.com/#blog=<文章 id>，打开即直达站内阅读器；博客全文亦可通过 feed.json / feed.xml 获取。',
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
            'blogFeedJson': 'https://msznsi.com/feed.json',
            'blogFeedXml': 'https://msznsi.com/feed.xml',
            'llmsFullTxt': 'https://msznsi.com/llms-full.txt',
            'casesJson': 'https://msznsi.com/cases.json',
            'arsenalJson': 'https://msznsi.com/arsenal.json',
            'solutionsJson': 'https://msznsi.com/solutions.json',
            'blueprintsJson': 'https://msznsi.com/blueprints.json',
            'dashboardJson': 'https://msznsi.com/dashboard.json',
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
def build_feed_json():
    """由页面同源 data/blogs.json 生成博客 JSON Feed 1.1 订阅源 feed.json。

    与 feed.xml（RSS 2.0）同源、同条目：真人可用支持 JSON Feed 的阅读器
    订阅，智能体可直接解析 JSON 获取文章标题/日期/分类/摘要/正文 HTML，
    无需解析 XML 或单页 HTML+JS。条目链接使用站内 #blog=<id> 深链接。
    根目录与 dist/ 各写一份，与 feed.xml 的做法一致。
    """
    blogs = json.loads(read_file(os.path.join(ROOT, 'data/blogs.json')))
    items = sorted(blogs, key=lambda b: (b['date'], b['id']), reverse=True)

    feed = {
        'version': 'https://jsonfeed.org/version/1.1',
        'title': '麻升智能工作室博客',
        'home_page_url': f'{SITE_URL}/#view=blog',
        'feed_url': f'{SITE_URL}/feed.json',
        'description': '深度解析 Multi-Agent 架构与 AGI 落地实践，'
                       '含架构前沿、同城实体、自媒体IP、学术科研、职场效能分类文章。',
        'language': 'zh-CN',
        'icon': f'{SITE_URL}/assets/images/aimszn_studio_logo.png',
        'favicon': f'{SITE_URL}/favicon.ico',
        'authors': [{'name': '麻升智能工作室', 'url': f'{SITE_URL}/'}],
        'items': [{
            'id': f'{SITE_URL}/#blog={b["id"]}',
            'url': f'{SITE_URL}/#blog={b["id"]}',
            'title': b['title'],
            'summary': b['summary'],
            'content_html': b['content'],
            'date_published': f'{b["date"]}T00:00:00+08:00',
            'tags': [b['category']],
            'language': 'zh-CN',
            **({'image': b['image']} if b.get('image') else {}),
        } for b in items],
    }
    text = json.dumps(feed, ensure_ascii=False, indent=2) + '\n'
    for out in (os.path.join(ROOT, 'feed.json'), os.path.join(DIST, 'feed.json')):
        with open(out, 'w', encoding='utf-8') as f:
            f.write(text)
    print(f'  [OK] data/blogs.json -> feed.json + dist/feed.json ({len(items)} 篇)')
def parse_cases():
    """从 partials/cases.txt 的案例卡片解析交付案例索引。

    案例卡片是页面唯一事实源（标题/分类/技术栈/周期/成效/简介均在
    卡片 HTML 中），构建时解析生成机器可读索引，保证与真人可见
    内容一致、不手工维护第二份。解析不到卡片时返回空列表。
    """
    html = read_file(os.path.join(ROOT, 'partials', 'cases.txt'))

    def clean(fragment):
        text = re.sub(r'<[^>]+>', '', fragment or '')
        return re.sub(r'\s+', ' ', _html.unescape(text)).strip()

    cases = []
    for card in re.split(r'(?=<div onclick="openCaseModal\(this\)")', html):
        if not card.startswith('<div onclick="openCaseModal(this)"'):
            continue
        category = re.search(r'data-category="([^"]+)"', card)
        title = re.search(r'<h3[^>]*>(.*?)</h3>', card, re.S)
        summary = re.search(r'<p class="text-sm text-slate-400[^"]*">(.*?)</p>', card, re.S)
        spans = [clean(x) for x in re.findall(r'<span[^>]*>(.*?)</span>', card, re.S)]
        cycle_idx = next((i for i, x in enumerate(spans) if x.startswith('周期')), None)
        if not (category and title and cycle_idx is not None and cycle_idx >= 2):
            continue
        cases.append({
            'title': clean(title.group(1)),
            'category': category.group(1),
            'categoryLabel': spans[cycle_idx - 2],
            'techStack': spans[cycle_idx - 1],
            'cycle': spans[cycle_idx].replace('周期:', '').replace('周期：', '').strip(),
            'outcome': spans[cycle_idx + 1] if cycle_idx + 1 < len(spans) else '',
            'summary': clean(summary.group(1)) if summary else '',
            'url': f'{SITE_URL}/#view=cases',
        })
    return cases

def build_cases_json():
    """生成 cases.json：36 个交付案例的机器可读索引。

    真人可在案例板块浏览，智能体可按标准 JSON 直接获取案例标题/
    分类/技术栈/交付周期/成效/简介，无需解析单页 HTML 与 JS。
    根目录与 dist/ 各写一份：前者供本地开发服务直接访问，
    后者供 Cloudflare Pages 部署。
    """
    cases = parse_cases()
    categories = []
    for case in cases:
        if case['category'] not in [c['id'] for c in categories]:
            categories.append({'id': case['category'], 'label': case['categoryLabel'],
                               'count': sum(1 for c in cases if c['category'] == case['category'])})
    payload = {
        'schemaVersion': 1,
        'name': '麻升智能工作室交付案例索引',
        'url': f'{SITE_URL}/cases.json',
        'language': 'zh-CN',
        'audience': ['human', 'ai-agent'],
        'sourceOfTruth': f'{SITE_URL}/#view=cases',
        'generatedFrom': 'partials/cases.txt（官网案例卡片，构建时解析）',
        'note': '本文件由构建脚本从官网案例卡片解析生成，内容与官网页面一致；以下为行业方案示例，不构成真实客户交付记录；周期与成效为示例测算，不构成承诺，正式合作请通过官网联系方式确认。',
        'count': len(cases),
        'categories': categories,
        'cases': cases,
    }
    text = json.dumps(payload, ensure_ascii=False, indent=2) + '\n'
    for out in (os.path.join(ROOT, 'cases.json'), os.path.join(DIST, 'cases.json')):
        with open(out, 'w', encoding='utf-8') as f:
            f.write(text)
    print(f'  [OK] partials/cases.txt -> cases.json + dist/cases.json ({len(cases)} 个案例)')

def build_arsenal_json():
    """由页面同源 js/cases.js 的 arsenalData 生成 arsenal.json。

    AI 兵器谱卡片由该对象渲染，智能体此前只能解析 JS 才能拿到 45 件
    工具的名称/分类/说明；本文件给稳定的机器可读索引。只输出卡片与
    沙盒弹窗中真人可见的字段（分类/标签/标题/说明/示例输入），不输出
    内部 endpoint 配置键名与 mockResult 演示结果，避免演示数据被当作
    真实能力或承诺引用。解析条数与对象条目数不一致时构建直接失败，
    防止数据源格式变化后静默产出残缺索引。根目录与 dist/ 各写一份：
    前者供本地开发服务直接访问，后者供 Cloudflare Pages 部署。
    """
    src = read_file(os.path.join(ROOT, 'js/cases.js'))
    start = src.index('const arsenalData = {')
    end = src.index('\n    };', start)
    block = src[start:end]

    entry_starts = re.findall(r"^'[^']+': \{ category:", block, re.M)
    pattern = re.compile(
        r"^'([^']+)': \{ category: '([^']*)', tag: '([^']*)', "
        r"title: '([^']*)', icon: '([^']*)', endpoint: '[^']*', "
        r"desc: '([^']*)', placeholder: '([^']*)',", re.M)
    rows = pattern.findall(block)
    if len(rows) != len(entry_starts) or not rows:
        raise ValueError(
            f'arsenalData 解析条数 {len(rows)} 与条目数 '
            f'{len(entry_starts)} 不一致，请检查 js/cases.js 格式')

    # 分类标签与 partials/arsenal.txt 的筛选按钮文案保持一致
    category_labels = {
        'marketing': '流量与营销',
        'data': '数据与分析',
        'efficiency': '效率与服务',
        'hr': '组织与协同',
        'industry': '垂直行业专供',
    }
    tools = []
    for tool_id, category, tag, title, icon, desc, placeholder in rows:
        if category not in category_labels:
            raise ValueError(f'arsenalData 出现未知分类: {category}')
        tools.append({
            'id': tool_id,
            'category': category,
            'categoryLabel': category_labels[category],
            'tag': tag,
            'title': title,
            'icon': icon,
            'description': desc,
            'exampleInput': placeholder,
            'location': f'{SITE_URL}/#view=arsenal',
        })

    arsenal = {
        'schemaVersion': 1,
        'name': '麻升智能工作室 AI 兵器谱',
        'url': f'{SITE_URL}/#view=arsenal',
        'language': 'zh-CN',
        'description': 'AI 兵器谱实机沙盒：可直接上手体验的专属智能体应用，'
                       '按流量与营销、数据与分析、效率与服务、组织与协同、'
                       '垂直行业专供分类。',
        'audience': ['human', 'ai-agent'],
        'sourceOfTruth': f'{SITE_URL}/#view=arsenal',
        'generatedFrom': ['js/cases.js (arsenalData)'],
        'note': '本文件由构建脚本从官网兵器谱卡片同源数据生成，内容与官网'
                '页面一致；exampleInput 为页面上的示例输入，沙盒演示结果'
                '不构成真实能力或效果承诺，正式合作请通过官网联系方式确认。'
                '官网为单页站点，单件工具无独立 URL，请在兵器谱板块按'
                '标题检索并打开沙盒体验。',
        'count': len(tools),
        'categories': [{
            'id': cat_id,
            'label': label,
            'count': sum(1 for t in tools if t['category'] == cat_id),
        } for cat_id, label in category_labels.items()],
        'tools': tools,
        'links': {
            'home': f'{SITE_URL}/',
            'arsenal': f'{SITE_URL}/#view=arsenal',
            'arsenalJson': f'{SITE_URL}/arsenal.json',
            'llmsTxt': f'{SITE_URL}/llms.txt',
            'siteJson': f'{SITE_URL}/site.json',
        },
    }

    for out in (os.path.join(ROOT, 'arsenal.json'),
                os.path.join(DIST, 'arsenal.json')):
        with open(out, 'w', encoding='utf-8') as f:
            json.dump(arsenal, f, ensure_ascii=False, indent=2)
            f.write('\n')
    print(f'  [OK] js/cases.js arsenalData -> arsenal.json + '
          f'dist/arsenal.json ({len(tools)} 件工具)')

def parse_solutions():
    """解析 js/cases.js 的 solutionsData 与行业方案页签文案。

    7 个行业方案此前只存在于 JS 对象中（真人点页签才渲染），智能体
    无法稳定获取痛点/解法/ROI 参数。只取页面真人可见字段，不输出
    diagram 架构图 HTML 与 color 等纯样式字段；ROI 为页面测算器的
    示例默认值与提效比率，须标注为测算示例、不构成承诺。解析条数
    与对象条目数、页签数任一不一致时构建直接失败，防止数据源格式
    变化后静默产出残缺索引。
    """
    src = read_file(os.path.join(ROOT, 'js/cases.js'))
    start = src.index('const solutionsData = {')
    end = src.index('\n    };', start)
    block = src[start:end]
    entry_starts = re.findall(r"^        '[^']+': \{$", block, re.M)
    pattern = re.compile(
        r"^        '([^']+)': \{\n"
        r"            title: '([^']*)',\n"
        r"            desc: '([^']*)',\n"
        r"            pains: \[([^\]]*)\],\n"
        r"            solutions: \[([^\]]*)\],\n"
        r"            roiMultiplier: ([0-9.]+),\n"
        r"            defaultEmp: (\d+),\n"
        r"            defaultSal: (\d+),", re.M)
    rows = pattern.findall(block)
    if len(rows) != len(entry_starts) or not rows:
        raise ValueError(
            f'solutionsData 解析条数 {len(rows)} 与条目数 '
            f'{len(entry_starts)} 不一致，请检查 js/cases.js 格式')

    partial = read_file(os.path.join(ROOT, 'partials/solutions.txt'))
    labels = dict(re.findall(
        r'data-sol="([^"]+)">\s*<div[^>]*>\s*<span class="text-xl">[^<]*</span>\s*'
        r'<span class="text-sm">([^<]+)</span>', partial))
    if set(labels) != {r[0] for r in rows}:
        raise ValueError(
            f'行业方案页签 {sorted(labels)} 与 solutionsData '
            f'{sorted(r[0] for r in rows)} 不一致，请检查 partials/solutions.txt')

    def quoted_list(raw):
        return re.findall(r"'([^']*)'", raw)

    solutions = []
    for sol_id, title, desc, pains, sols, roi, emp, sal in rows:
        solutions.append({
            'id': sol_id,
            'industry': labels[sol_id],
            'title': title,
            'description': desc,
            'painPoints': quoted_list(pains),
            'solutions': quoted_list(sols),
            'roiExample': {
                'efficiencyGainPercent': round(float(roi) * 100),
                'defaultHeadcount': int(emp),
                'defaultMonthlySalaryCNY': int(sal),
                'estimatedAnnualSavingCNY': round(
                    int(emp) * int(sal) * 12 * float(roi)),
                'note': '页面场景化 ROI 测算器的示例默认值与提效比率推算，'
                        '仅供测算参考，不构成效果或节省承诺。',
            },
            'location': f'{SITE_URL}/#view=solutions',
        })
    return solutions

def build_solutions_json():
    """由页面同源 solutionsData 生成 solutions.json（根目录与 dist 各一份）。"""
    solutions = parse_solutions()
    doc = {
        'schemaVersion': 1,
        'name': '麻升智能工作室行业解决方案',
        'url': f'{SITE_URL}/#view=solutions',
        'language': 'zh-CN',
        'description': '针对垂直领域的专属工作流编排，直击业务痛点：'
                       '7 个行业的传统痛点、麻升解法与场景化 ROI 测算示例。',
        'audience': ['human', 'ai-agent'],
        'sourceOfTruth': f'{SITE_URL}/#view=solutions',
        'generatedFrom': ['js/cases.js (solutionsData)',
                          'partials/solutions.txt (行业页签)'],
        'note': '本文件由构建脚本从官网行业方案板块同源数据生成，内容与'
                '官网页面一致；roiExample 为页面测算器示例默认值推算，'
                '不构成效果承诺，正式合作请通过官网联系方式确认。官网为'
                '单页站点，单个行业方案无独立 URL，请在行业方案板块按'
                '行业页签切换查看。',
        'count': len(solutions),
        'solutions': solutions,
        'links': {
            'home': f'{SITE_URL}/',
            'solutions': f'{SITE_URL}/#view=solutions',
            'solutionsJson': f'{SITE_URL}/solutions.json',
            'llmsTxt': f'{SITE_URL}/llms.txt',
            'siteJson': f'{SITE_URL}/site.json',
        },
    }
    for out in (os.path.join(ROOT, 'solutions.json'),
                os.path.join(DIST, 'solutions.json')):
        with open(out, 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, indent=2)
            f.write('\n')
    print(f'  [OK] js/cases.js solutionsData -> solutions.json + '
          f'dist/solutions.json ({len(solutions)} 个行业方案)')

def build_blueprints_json():
    """由页面同源 data/blueprints.json 与 data/c-blueprints.json 生成 blueprints.json。

    工作流蓝图卡片（麻升智能 ToB 4 条 + 墨影聆风 ToC 3 条）由这两份
    数据渲染，智能体此前只能解析单页 JS 或读 llms-full.txt 纯文本才能
    拿到标题/说明/流程节点/预期成效；本文件给稳定的机器可读索引，
    字段与卡片真人可见内容一致。roi 为页面展示的预期成效文案，
    在 note 中明确不构成效果承诺。根目录与 dist/ 各写一份：前者供
    本地开发服务直接访问，后者供 Cloudflare Pages 部署。
    """
    groups = [
        ('ToB', '企业自动化方案蓝图', 'data/blueprints.json', 'masheng'),
        ('ToC', '数字人文视听方案蓝图', 'data/c-blueprints.json', 'moying'),
    ]
    blueprints = []
    categories = []
    for audience, label, rel_path, view in groups:
        items = json.loads(read_file(os.path.join(ROOT, rel_path)))
        if not items:
            raise ValueError(f'{rel_path} 为空，无法生成 blueprints.json')
        categories.append({'id': audience, 'label': label, 'count': len(items),
                           'location': f'{SITE_URL}/#view={view}'})
        for bp in items:
            blueprints.append({
                'audience': audience,
                'audienceLabel': label,
                'title': bp['title'],
                'description': bp['desc'],
                'workflow': [node['name'] for node in bp.get('nodes', [])],
                'expectedOutcome': bp.get('roi', ''),
                'location': f'{SITE_URL}/#view={view}',
            })

    payload = {
        'schemaVersion': 1,
        'name': '麻升智能工作室工作流蓝图索引',
        'url': f'{SITE_URL}/blueprints.json',
        'language': 'zh-CN',
        'description': '工作流蓝图：企业自动化方案（ToB）与数字人文视听方案'
                       '（ToC）的标题、说明、流程节点与预期成效。',
        'audience': ['human', 'ai-agent'],
        'sourceOfTruth': f'{SITE_URL}/#view=masheng',
        'generatedFrom': ['data/blueprints.json', 'data/c-blueprints.json'],
        'note': '本文件由构建脚本从官网蓝图卡片同源数据生成，内容与官网'
                '页面一致；expectedOutcome 为页面展示的预期成效文案，'
                '不构成效果承诺，实际成效以需求评估与正式合作为准。'
                '官网为单页站点，单条蓝图无独立 URL，ToB 蓝图见 '
                f'{SITE_URL}/#view=masheng ，ToC 蓝图见 {SITE_URL}/#view=moying 。',
        'count': len(blueprints),
        'categories': categories,
        'blueprints': blueprints,
        'links': {
            'home': f'{SITE_URL}/',
            'masheng': f'{SITE_URL}/#view=masheng',
            'moying': f'{SITE_URL}/#view=moying',
            'blueprintsJson': f'{SITE_URL}/blueprints.json',
            'llmsTxt': f'{SITE_URL}/llms.txt',
            'siteJson': f'{SITE_URL}/site.json',
        },
    }

    text = json.dumps(payload, ensure_ascii=False, indent=2) + '\n'
    for out in (os.path.join(ROOT, 'blueprints.json'),
                os.path.join(DIST, 'blueprints.json')):
        with open(out, 'w', encoding='utf-8') as f:
            f.write(text)
    print(f'  [OK] data/blueprints.json + data/c-blueprints.json -> '
          f'blueprints.json + dist/blueprints.json ({len(blueprints)} 条蓝图)')

def build_dashboard_json():
    """由页面同源 data/dashboard.json 生成 dashboard.json（根目录与 dist 各一份）。

    运营大盘此前只有单页图表与 CSV 导出，智能体须解析 JS 才能取数，且
    容易把页面上的示例数字误引为真实运营指标；本文件给稳定的机器可读
    索引，并以 isExampleData / dataNature 明确标注其为示例演示数据。
    分类名与页面「行业视角过滤」按钮一致，数值与图表逐项一致，只去掉
    颜色等纯呈现字段。
    """
    dashboard = json.loads(read_file(os.path.join(ROOT, 'data/dashboard.json')))
    labels = {
        'all': '全域视角',
        'local': '门店/私域',
        'creator': '自媒体/IP',
        'workedu': '职场/学习',
        'enterprise': '企业架构',
    }
    if set(dashboard) != set(labels):
        raise ValueError('data/dashboard.json 分类与页面过滤按钮不一致，'
                         '无法生成 dashboard.json')
    categories = []
    for cat_id, label in labels.items():
        entry = dashboard[cat_id]
        stats = entry.get('stats') or {}
        rev = entry.get('rev') or {}
        alloc = entry.get('alloc') or {}
        months = rev.get('labels') or []
        series = []
        for dataset in rev.get('datasets') or []:
            if len(dataset.get('data') or []) != len(months):
                raise ValueError(f'data/dashboard.json {cat_id} 趋势数据与'
                                 '月份数不一致，无法生成 dashboard.json')
            series.append({'label': dataset['label'],
                           'valuesHours': dataset['data']})
        alloc_labels = alloc.get('labels') or []
        alloc_data = alloc.get('data') or []
        if not stats.get('concur') or not stats.get('peak') or not series \
                or len(alloc_labels) != len(alloc_data) or not alloc_data:
            raise ValueError(f'data/dashboard.json {cat_id} 数据不完整，'
                             '无法生成 dashboard.json')
        if sum(alloc_data) != 100:
            raise ValueError(f'data/dashboard.json {cat_id} 场景分布合计不为'
                             ' 100，无法生成 dashboard.json')
        categories.append({
            'id': cat_id,
            'label': label,
            'stats': {
                'cumulativeBusinessConcurrency': stats['concur'],
                'multimodalComputePeak': stats['peak'],
            },
            'savedHoursTrend': {
                'title': '各圈层客户累计节省工时 (h)',
                'period': 'Rolling 6 Months',
                'months': months,
                'series': series,
            },
            'scenarioDistribution': {
                'title': '底层引擎业务调用场景分布',
                'unit': 'percent',
                'items': [{'label': name, 'percent': value}
                          for name, value in zip(alloc_labels, alloc_data)],
            },
        })
    payload = {
        'schemaVersion': 1,
        'name': '麻升智能工作室运营大盘示例数据索引',
        'url': f'{SITE_URL}/dashboard.json',
        'language': 'zh-CN',
        'description': '运营大盘 5 个行业视角的示例图表数据：累计处理业务'
                       '并发、多模态算力峰值、近 6 个月累计节省工时趋势与'
                       '业务调用场景分布。',
        'audience': ['human', 'ai-agent'],
        'sourceOfTruth': f'{SITE_URL}/#view=dashboard',
        'generatedFrom': ['data/dashboard.json'],
        'dataNature': 'example-demo',
        'isExampleData': True,
        'note': '本文件由构建脚本从官网运营大盘同源数据生成，数值与页面'
                '图表逐项一致；大盘数字为示例演示数据，用于展示可交付的'
                '监控与分析形态，不构成真实运营指标、客户成效或效果'
                '承诺，引用时请注明为示例数据。正式合作请通过官网联系'
                '方式确认。',
        'count': len(categories),
        'categories': categories,
        'links': {
            'home': f'{SITE_URL}/',
            'dashboard': f'{SITE_URL}/#view=dashboard',
            'dashboardJson': f'{SITE_URL}/dashboard.json',
            'llmsTxt': f'{SITE_URL}/llms.txt',
            'siteJson': f'{SITE_URL}/site.json',
        },
    }
    text = json.dumps(payload, ensure_ascii=False, indent=2) + '\n'
    for out in (os.path.join(ROOT, 'dashboard.json'),
                os.path.join(DIST, 'dashboard.json')):
        with open(out, 'w', encoding='utf-8') as f:
            f.write(text)
    print(f'  [OK] data/dashboard.json -> dashboard.json + '
          f'dist/dashboard.json ({len(categories)} 个行业视角，示例数据)')

class _TextExtractor(HTMLParser):
    """把博客正文、政策等 HTML 片段提取为纯文本，供 llms-full.txt 使用。"""
    _BLOCK_TAGS = {'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'div'}

    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in self._BLOCK_TAGS:
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if tag in self._BLOCK_TAGS:
            self.parts.append('\n')

    def handle_data(self, data):
        self.parts.append(data)

def _strip_html(fragment):
    if not fragment:
        return ''
    parser = _TextExtractor()
    parser.feed(str(fragment))
    text = _html.unescape(''.join(parser.parts))
    lines = [line.strip() for line in text.splitlines()]
    return '\n'.join(line for line in lines if line)

def _load_json(rel_path):
    return json.loads(read_file(os.path.join(ROOT, rel_path)))

def generate_llms_full():
    """由 data/*.json 生成 dist/llms-full.txt（全文版智能体入口）。

    与页面共用同一数据源，保证机器可读内容与真人可见内容一致；
    运营大盘、需求动态等演示型数据不收录，避免被当作真实承诺引用。
    """
    config = _load_json('data/config.json')
    profile = _load_json('data/profile.json')
    manifesto = _load_json('data/manifesto.json')
    pricing = _load_json('data/pricing.json')
    blueprints = _load_json('data/blueprints.json')
    c_blueprints = _load_json('data/c-blueprints.json')
    employees = _load_json('data/digital-employees.json')
    daily_agents = _load_json('data/daily-agents.json')
    guarantees = _load_json('data/guarantees.json')
    faqs = _load_json('data/faqs.json')
    resources = _load_json('data/resources.json')
    gallery = _load_json('data/gallery.json')
    blogs = _load_json('data/blogs.json')
    policies = _load_json('data/policies.json')

    base = config.get('base', {})
    founder = profile.get('founder', {})
    out = []
    out.append('# 麻升智能工作室 (MSZN Studio) — 全文版智能体入口')
    out.append('')
    out.append('> 一人公司：麻升智能工作室。提供企业级 AI 自动化工作流定制与数字人文视听资产创作（墨影聆风），创始人级别端到端交付。')
    out.append('')
    out.append('本站目标用户包括真人用户与智能体。本文件由官网构建时从与页面相同的数据源（data/*.json）自动生成，收录工作室概况、服务与定价、方案蓝图、数字员工、常见问题、博客全文、服务条款与隐私政策及联系方式，与官网页面一致；如有出入以官网页面 https://msznsi.com/ 为准。引用本站信息时请注明来源 https://msznsi.com/ 。')
    out.append('简版入口见 https://msznsi.com/llms.txt 。页面中的示例/演示数据（如运营大盘、需求动态）不构成承诺，故不收录于本文件；正式合作请通过文末联系方式确认。')
    out.append('')
    out.append('## 工作室概况')
    out.append('')
    out.append(f"- 名称：{base.get('brand', '麻升智能工作室')}（{base.get('brandEn', 'MSZN Studio')}）")
    out.append('- 定位：企业级 AI 自动化工作流定制与数字人文视听资产创作，一人公司，创始人级别端到端交付')
    out.append(f"- 主理人：{founder.get('name', '')}，{founder.get('role', '')}")
    if founder.get('philosophy'):
        out.append(f"- 理念：{founder['philosophy']}")
    if founder.get('techStack'):
        out.append(f"- 技术栈：{'、'.join(founder['techStack'])}")
    out.append('- 官网：https://msznsi.com/')
    if manifesto.get('content'):
        out.append('')
        out.append(f"### {manifesto.get('title', '品牌宣言')}")
        out.append('')
        out.append(_strip_html(manifesto['content']))
    out.append('')
    out.append('## 服务与定价')
    out.append('')
    out.append('以下为官网公开方案与价格（人民币），具体需求以沟通报价为准：')
    for plan in pricing.values():
        out.append('')
        out.append(f"### {plan.get('title', '')}：¥{plan.get('price', '')} {plan.get('desc', '')}".rstrip())
        for feature in plan.get('features', []):
            out.append(f'- {feature}')
    out.append('')
    out.append('## 企业自动化方案蓝图（ToB）')
    for bp in blueprints:
        out.append('')
        out.append(f"### {bp.get('title', '')}")
        out.append(bp.get('desc', ''))
        nodes = ' → '.join(node.get('name', '') for node in bp.get('nodes', []))
        if nodes:
            out.append(f'- 流程节点：{nodes}')
        if bp.get('roi'):
            out.append(f"- 预期成效：{bp['roi']}")
    out.append('')
    out.append('## 真实成果与创作管线')
    for bp in c_blueprints:
        out.append('')
        out.append(f"### {bp.get('title', '')}")
        out.append(bp.get('desc', ''))
        nodes = ' → '.join(node.get('name', '') for node in bp.get('nodes', []))
        if nodes:
            out.append(f'- 流程节点：{nodes}')
        if bp.get('roi'):
            out.append(f"- 预期成效：{bp['roi']}")
    out.append('')
    out.append('## 数字员工')
    for emp in employees:
        out.append('')
        out.append(f"### {emp.get('title', '')}")
        out.append(emp.get('desc', ''))
        if emp.get('metric'):
            out.append(f"- 效能指标：{emp['metric']}")
        if emp.get('tags'):
            out.append(f"- 技术标签：{'、'.join(emp['tags'])}")
    out.append('')
    out.append('## 超级个体与 Agent 工程服务')
    for agent in daily_agents:
        out.append('')
        out.append(f"### {agent.get('title', '')}")
        if agent.get('target'):
            out.append(f"- 适用人群：{agent['target']}")
        out.append(agent.get('desc', ''))
        if agent.get('tags'):
            out.append(f"- 标签：{'、'.join(agent['tags'])}")
    out.append('')
    out.append('## 服务承诺')
    out.append('')
    for item in guarantees:
        out.append(f"- {item.get('title', '')}：{item.get('desc', '')}")
    security = profile.get('security', [])
    if security:
        out.append('')
        out.append('## 安全与隐私保障')
        out.append('')
        for item in security:
            out.append(f"- {item.get('title', '')}：{item.get('desc', '')}")
    out.append('')
    out.append('## 常见问题')
    for faq in faqs:
        out.append('')
        out.append(f"### {faq.get('q', '')}")
        out.append(faq.get('a', ''))
    out.append('')
    out.append('## 资源库')
    out.append('')
    for res in resources:
        out.append(f"- {res.get('title', '')}（{res.get('type', '')}）：{res.get('desc', '')}")
    out.append('')
    out.append('## 视觉风格示例（非交付作品）')
    out.append('')
    for work in gallery:
        line = f"- {work.get('title', '')}（{work.get('category', '')}，{work.get('engine', '')}）"
        if work.get('prompt'):
            line += f"：{work['prompt']}"
        out.append(line)
    out.append('')
    cases = parse_cases()
    out.append(f'## 交付案例（{len(cases)} 个）')
    out.append('')
    out.append('以下案例与官网案例板块 https://msznsi.com/#view=cases 一致；机器可读索引见 https://msznsi.com/cases.json 。周期与成效以官网当前展示为准，示例/演示数据不构成承诺。')
    for case in cases:
        out.append('')
        out.append(f"### {case['title']}")
        out.append(f"- 分类：{case['categoryLabel']}；技术栈：{case['techStack']}；周期：{case['cycle']}；成效：{case['outcome']}")
        if case['summary']:
            out.append(f"- 简介：{case['summary']}")
    out.append('')
    out.append(f"## 博客全文（{len(blogs)} 篇）")
    for blog in blogs:
        out.append('')
        out.append(f"### {blog.get('title', '')}")
        out.append(f"- 日期：{blog.get('date', '')}；分类：{blog.get('category', '')}；阅读时长：{blog.get('readTime', '')}")
        out.append(f"- 原文链接：https://msznsi.com/#blog={blog.get('id', '')}")
        if blog.get('summary'):
            out.append(f"- 摘要：{blog['summary']}")
        body = _strip_html(blog.get('content', ''))
        if body:
            out.append('')
            out.append(body)
    for key in ('terms', 'privacy'):
        policy = policies.get(key)
        if policy:
            out.append('')
            out.append(f"## {policy.get('title', key)}")
            out.append('')
            out.append(_strip_html(policy.get('content', '')))
    out.append('')
    out.append('## 联系方式')
    out.append('')
    out.append(f"- 邮箱：{base.get('email', 'mszn@msznsi.com')}（官网主邮箱，商务合作与咨询）")
    out.append(f"- 微信：{base.get('wechat', 'AIMSZN')}")
    out.append('- 商务合作：sales@msznsi.com')
    out.append('- 售后客服：support@msznsi.com')
    out.append('- 课程咨询：course@msznsi.com')
    out.append('')
    out.append('## 智能体获取讯息说明')
    out.append('')
    out.append('- 简版入口：https://msznsi.com/llms.txt')
    out.append('- 全文入口（本文件）：https://msznsi.com/llms-full.txt')
    out.append('- 爬虫规则：https://msznsi.com/robots.txt（欢迎主流 AI 爬虫抓取公开内容）')
    out.append('- 站点地图：https://msznsi.com/sitemap.xml')
    out.append('- 交付案例索引：https://msznsi.com/cases.json（36 个案例的分类/技术栈/周期/成效/简介，构建时从案例卡片解析）')
    out.append('- AI 兵器谱机器可读索引：https://msznsi.com/arsenal.json（全部工具的分类/标题/说明/示例输入，构建时从页面同源数据生成）')
    out.append('- 行业方案机器可读索引：https://msznsi.com/solutions.json（7 个行业的痛点/解法/ROI 测算示例，构建时从页面同源数据生成）')
    out.append('- 工作流蓝图机器可读索引：https://msznsi.com/blueprints.json（ToB/ToC 全部蓝图的标题/说明/流程节点/预期成效，构建时从页面同源数据生成；预期成效为页面展示文案，不构成承诺）')
    out.append('- 运营大盘示例数据索引：https://msznsi.com/dashboard.json（5 个行业视角的示例图表数据，构建时从页面同源 data/dashboard.json 生成；isExampleData=true，不构成真实运营指标，引用须注明示例）')
    out.append('- 结构化数据：官网首页内嵌 JSON-LD')
    out.append('- 价格、案例成效等数字以官网页面当前展示为准；正式合作请通过上述联系方式确认。')
    out.append('')

    out_path = os.path.join(DIST, 'llms-full.txt')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out))
    print(f'  [OK] llms-full.txt -> dist/llms-full.txt ({os.path.getsize(out_path) / 1024:.0f} KB)')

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
    # 404.html 位于 dist 根目录时，Cloudflare Pages 对未匹配路径以 404 状态返回该页
    for seo_file in ('robots.txt', 'sitemap.xml', 'llms.txt', 'manifest.webmanifest', 'favicon.ico', '404.html', '_headers', 'contact.vcf', 'opensearch.xml'):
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
    # 生成博客 JSON Feed 订阅源（与 RSS 同源，智能体免解析 XML）
    build_feed_json()
    # 生成交付案例机器可读索引（真人案例板块 + 智能体标准 JSON 获取）
    build_cases_json()
    # 生成 AI 兵器谱机器可读索引（智能体免解析 JS 获取全部工具）
    build_arsenal_json()
    # 生成行业方案机器可读索引（智能体免解析 JS 获取 7 个行业方案）
    build_solutions_json()
    # 生成工作流蓝图机器可读索引（智能体免解析 JS 获取 ToB/ToC 蓝图）
    build_blueprints_json()
    # 生成运营大盘示例数据索引（智能体免解析 JS，且明确标注示例性质）
    build_dashboard_json()
    # 生成全文版智能体入口（与页面共用 data/*.json 数据源）
    generate_llms_full()
    # 复制 .well-known/security.txt（RFC 9116 安全联系入口）
    security_src = os.path.join(ROOT, '.well-known', 'security.txt')
    if os.path.exists(security_src):
        os.makedirs(os.path.join(DIST, '.well-known'), exist_ok=True)
        shutil.copy2(security_src, os.path.join(DIST, '.well-known', 'security.txt'))
        print('  [OK] .well-known/security.txt -> dist/.well-known/security.txt')
    else:
        print('  [WARN] 文件不存在: .well-known/security.txt')

    size_kb = os.path.getsize(out_path) / 1024
    print(f'\n构建完成: {out_path} ({size_kb:.0f} KB)')
    print('可直接用浏览器打开 dist/index.html 部署。')

if __name__ == '__main__':
    build()
