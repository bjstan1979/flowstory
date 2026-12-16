"""End-to-end evidence and rejection checks with ephemeral test fixtures only."""
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]


def cli(*args, success=True):
    result = subprocess.run(["node", "dist/cli.js", *args], cwd=ROOT,
                            capture_output=True, text=True, timeout=120)
    assert (result.returncode == 0) == success, result.stderr
    return result.stdout if success else result.stderr


with TemporaryDirectory() as tmp:
    html = Path(tmp) / 'fixture.html'
    output = cli('agent', '.', 'examples/director-plan.json', '-o', html, '--capture')
    assert 'PENDING' in output
    feedback = next(Path(tmp).glob('*.review-*/review.json'))
    form = json.loads(feedback.read_text())
    review = ['review', '.', html, feedback]
    assert 'Incomplete review' in cli(*review, success=False)
    # Simulate a structured response to exercise file checks, never publish it.
    form.update(verdict='PASS', reviewer='integration-test')
    form['firstLook'] = {key: 'fixture-' + key for key in form['firstLook']}
    form['firstLook'].update(guessed=False, prediction=1, ruleStep=3)
    for i, item in enumerate(form['checks']):
        item['evidence'] = f'fixture-{i}'
    feedback.write_text(json.dumps(form))
    assert 'PASS ·' in cli(*review)
    (feedback.parent / 'mobile-quiz.png').write_bytes(b'changed')
    assert 'Screenshot changed' in cli(*review, success=False)
    html.write_text(html.read_text() + ' ')
    assert 'HTML changed' in cli(*review, success=False)
    print('Reader review capture, pending, evidence and version checks passed')
