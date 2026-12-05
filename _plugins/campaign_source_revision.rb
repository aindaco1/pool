# Let the dashboard recognize published Markdown that exactly matches the GitHub listing.
require "digest"

Jekyll::Hooks.register :site, :post_read do |site|
  site.collections.fetch("campaigns").docs.each do |campaign|
    data = campaign.data
    data.delete("source_blob_sha")
    next if data["published"] == false || data["preview_only"] || data["previewOnly"]
    next if data["visibility"].to_s.strip.downcase == "preview"

    content = File.binread(campaign.path)
    data["source_blob_sha"] = Digest::SHA1.hexdigest("blob #{content.bytesize}\0".b + content)
  end
end
