# skins 自定义素材目录

把你自己有使用权的图片放进这里，就能替换游戏内的美术。

## 使用方法
1. 复制 `index.example.json` 为 `index.json`
2. 按格式填写映射（键=图鉴编号 m1~m156 或精灵名；值=图片路径）
3. 刷新游戏页面即可生效（仅 http(s) 访问时生效，双击 file:// 打开会跳过）

## 格式
{
  "title": "skins/title.png",     // 标题页神兽插画（可选）
  "mons": {
    "m4": "skins/mons/fox.png",   // 按编号
    "焰尾狐": "skins/mons/fox.png" // 或按名字
  }
}

注意：请使用你拥有使用权的素材（自绘/授权购买/CC0）。
