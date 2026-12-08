
#!/usr/bin/env sh
# DEPRECATED
echo "husky - DEPRECATED

Please remove the following two lines from your hook:

#!/usr/bin/env sh
. \"\$(dirname -- \"\$0\")/_/husky.sh\"

They WILL FAIL in v10.0.0
" >&2
