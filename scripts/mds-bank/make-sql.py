#!/usr/bin/env python3
"""Turn the MDS question bank (JSON files here) into one SQL file.

Bank format: correct answer is always options[0]. This script shuffles the
options the same way every run (seeded by the question text) and sets
`correct` to where the right answer lands. Subjects are interleaved so the
two questions of a day come from different subjects.

Usage: python3 make-sql.py OUT.sql
"""
import hashlib, json, os, random, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SUBJECTS = ['anatomy', 'physiology', 'biochemistry', 'pathology', 'microbiology', 'pharmacology',
            'medicine', 'surgery', 'dental-anatomy', 'dental-materials', 'oral-pathology',
            'oral-medicine', 'endodontics', 'prosthodontics', 'periodontics', 'orthodontics',
            'pedodontics', 'oral-surgery', 'public-health']
# Subject for each Weekly Case, in file order.
WEEKLY_SUBJECTS = [
    'endodontics', 'pedodontics', 'oral-medicine', 'pedodontics', 'prosthodontics', 'oral-surgery',
    'oral-surgery', 'periodontics', 'periodontics', 'endodontics', 'oral-surgery', 'oral-pathology',
    'endodontics', 'oral-surgery', 'oral-pathology', 'orthodontics', 'oral-medicine', 'periodontics',
    'periodontics', 'orthodontics', 'endodontics', 'endodontics', 'medicine', 'pedodontics',
    'endodontics', 'orthodontics', 'oral-pathology', 'pedodontics', 'prosthodontics', 'oral-medicine',
    'oral-medicine', 'periodontics', 'oral-medicine', 'oral-medicine', 'dental-materials', 'prosthodontics',
    'prosthodontics', 'endodontics', 'periodontics', 'medicine', 'orthodontics', 'oral-surgery',
    'oral-surgery', 'oral-pathology', 'oral-pathology', 'dental-anatomy', 'pharmacology', 'orthodontics',
    'medicine', 'prosthodontics', 'endodontics', 'public-health', 'oral-surgery']


def seeded(text):
    return random.Random(int(hashlib.sha256(text.encode()).hexdigest()[:12], 16))


def shuffle(question, options):
    order = list(range(4))
    seeded(question).shuffle(order)
    return [options[i] for i in order], order.index(0)


def lit(s):
    if s is None:
        return 'null'
    tag = '$q$'
    assert tag not in s, s
    return f'{tag}{s}{tag}'


def check(q, opts, expl):
    assert 10 <= len(q) <= 600, q
    assert 10 <= len(expl) <= 1500, q
    assert len(opts) == 4 and len(set(opts)) == 4, q


def main(out):
    rows = []  # (kind, subject, title, question, options, correct, explanation, reference, seq)
    per = {}
    for s in SUBJECTS:
        items = json.load(open(os.path.join(HERE, f'{s}.json')))
        seeded('order-' + s).shuffle(items)
        per[s] = items
    seq = 0
    while any(per.values()):
        for s in SUBJECTS:
            if per[s]:
                q, opts, c, expl, ref = per[s].pop(0)
                assert c == 0
                check(q, opts, expl)
                o, correct = shuffle(q, opts)
                seq += 1
                rows.append(('daily', s, None, q, o, correct, expl, ref, seq))
    daily = seq
    weekly = json.load(open(os.path.join(HERE, 'weekly-cases.json')))
    assert len(weekly) == len(WEEKLY_SUBJECTS)
    for i, (title, q, opts, c, expl, ref) in enumerate(weekly):
        assert c == 0
        check(q, opts, expl)
        o, correct = shuffle(q, opts)
        rows.append(('weekly', WEEKLY_SUBJECTS[i], title, q, o, correct, expl, ref, i + 1))

    lines = [
        '-- Daily MDS Questions bank, prepared by dentistIN (Ashish, 13 Dec 2026).',
        f'-- {daily} daily questions (2 a day = about {daily // 2} days) + {len(weekly)} Weekly Cases.',
        '-- Run in the Supabase SQL editor AFTER mds-daily/2. Safe to run twice:',
        '-- a question already in the table (same text) is skipped.',
        '-- Nothing shows until the app has 100 students (and MDS_DAILY_ENABLED=true).',
        '',
        'with bank (kind, subject, title, question, options, correct, explanation, reference, seq) as (values',
    ]
    vals = []
    for kind, s, title, q, o, correct, expl, ref, sq in rows:
        arr = 'array[' + ', '.join(lit(x) for x in o) + ']'
        vals.append(f"  ('{kind}', '{s}', {lit(title)}, {lit(q)}, {arr}, {correct}, {lit(expl)}, {lit(ref)}, {sq})")
    lines.append(',\n'.join(vals))
    lines += [
        ')',
        'insert into public.mds_questions (kind, subject, title, question, options, correct, explanation, reference, seq, source, status, checked_by)',
        "select b.kind, b.subject, b.title, b.question, b.options, b.correct::smallint, b.explanation, b.reference, b.seq, 'dentistin', 'checked', '{}'",
        'from bank b',
        'where not exists (select 1 from public.mds_questions m where m.question = b.question);',
        '',
        f'-- CHECK: should show daily {daily} and weekly {len(weekly)}.',
        "select kind, count(*) from public.mds_questions where source = 'dentistin' group by kind order by kind;",
        '',
    ]
    open(out, 'w').write('\n'.join(lines))
    print(f'daily {daily}, weekly {len(weekly)} -> {out}')


if __name__ == '__main__':
    main(sys.argv[1])
