# Shanghai Field Guide

给老板们的上海手机指南。网页：https://aleizo.github.io/Shanghai-Guide/

## 怎么改内容

1. 打开 [guide.yml](guide.yml)，点右上角的铅笔。
2. 改文字、时间或地址，点 **Commit changes**。
3. 约一分钟后，网页更新。

地点、照片、短语都在这一个文件里，写法见文件开头。
写错格式也没关系：网页保持上一版，[Actions](../../actions) 里会写明哪一行有问题。

| 想做的事 | 改法 |
|---|---|
| 暂时藏起一个地点 | 在它下面加一行 `show: false` |
| 换一句话介绍 | 改 `summary`，越短越好 |
| 换照片 | 把图传到 `photos` 文件夹，再改 `photo` 的文件名 |

## 在电脑上预览

`node tools/build.mjs`，然后打开 `_site/index.html`。不需要安装别的东西。

照片作者和授权见 [photos/CREDITS.md](photos/CREDITS.md)。
