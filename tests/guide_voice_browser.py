"""Pass voiced guide HTML paths. Checks embedded audio without network access."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    for file in sys.argv[1:]:
        page = browser.new_page(offline=True)
        page.set_default_timeout(5000)
        page.add_init_script("""window.tracks=[];const A=Audio;
            window.Audio=function(...args){const a=new A(...args);tracks.push(a);return a}""")
        page.goto(Path(file).resolve().as_uri())
        count = page.evaluate("""async () => {
          const {audioMap, spec} = JSON.parse(document.querySelector('#flowstory-data').textContent);
          const context = new OfflineAudioContext(1,1,24000);
          const keys = spec.acts.flatMap(a => a.steps.map(s=>a.id+':'+s.id));
          for(let i=0;i<spec.guide.steps.length+2;i++) keys.push('@guide/'+i);
          for(const k of keys){
            const buffer = await context.decodeAudioData(await (await fetch(audioMap[k])).arrayBuffer());
            if(!buffer.getChannelData(0).some(x=>Math.abs(x)>.01)) throw Error(k);
          }
          return keys.length;
        }""")
        button = page.locator('.guide-voice')
        button.click()
        playing = "a=>a && !a.paused && !a.muted && a.currentTime>.12"
        clip = page.locator('audio')
        page.wait_for_function(f"({playing})(document.querySelector('audio'))")
        button.click()
        page.wait_for_function("document.querySelector('audio').paused")
        button.click()
        for i in range(page.locator('.walk nav button').count()+1):
            page.wait_for_function(f"({playing})(document.querySelector('audio'))")
            current = clip.element_handle()
            current.evaluate("a=>a.currentTime=a.duration-.1")
            page.wait_for_function("a=>!a.isConnected || a.ended",arg=current)
            if i < page.locator('.walk nav button').count():
                page.wait_for_function("a=>!a.isConnected",arg=current)
        page.locator('.answers button').first.click()
        page.wait_for_function(f"({playing})(document.querySelector('audio'))")
        feedback = clip.element_handle()
        page.get_by_role('button',name='首页概览').click()
        page.wait_for_function("a=>a.paused",arg=feedback)
        page.locator('.fs-primary-cta').click()
        page.wait_for_function(f"({playing})(tracks.at(-1))")
        print(file, count, 'clips OK')
        page.close()
    browser.close()
